"use strict";

(() => {
    const config = window.RELAY_UI_CONFIG;

    if (!config) {
        throw new Error("RELAY_UI_CONFIG was not loaded");
    }

    const relayMap = new Map(
        config.relays.map(relay => [relay.number, relay])
    );

    const setMap = new Map();

    for (const application of config.applications) {
        for (const set of application.sets) {
            setMap.set(
                RelayScheduler.getSetKey(
                    application.id,
                    set.id
                ),
                { application, set }
            );
        }
    }

    const weekdays = [
        { number: 1, shortName: "Mon", name: "Monday" },
        { number: 2, shortName: "Tue", name: "Tuesday" },
        { number: 3, shortName: "Wed", name: "Wednesday" },
        { number: 4, shortName: "Thu", name: "Thursday" },
        { number: 5, shortName: "Fri", name: "Friday" },
        { number: 6, shortName: "Sat", name: "Saturday" },
        { number: 0, shortName: "Sun", name: "Sunday" }
    ];

    const tabsElement =
        document.getElementById("application-tabs");

    const tabContentElement =
        document.getElementById("application-tab-content");

    const titleElement =
        document.getElementById("application-title");

    const statusElement =
        document.getElementById("controller-status");

    const messageAreaElement =
        document.getElementById("message-area");

    const schedulerStartButton =
        document.getElementById("scheduler-start-button");

    const schedulerStopButton =
        document.getElementById("scheduler-stop-button");

    const allOffButton =
        document.getElementById("all-relays-off-button");

    const isLocalFilePreview =
        window.location.protocol === "file:";

    let pollingRequestInProgress = false;

    function escapeHtml(value) {
        return String(value)
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;")
            .replaceAll("'", "&#039;");
    }

    function validateConfiguration() {
        if (
            !Number.isInteger(config.totalRelays) ||
            config.totalRelays < 1 ||
            config.totalRelays > config.maxRelays
        ) {
            throw new Error("Invalid relay count");
        }

        if (config.relays.length !== config.totalRelays) {
            throw new Error("Relay array length mismatch");
        }

        const assigned = new Set();

        for (const application of config.applications) {
            for (const set of application.sets) {
                if (typeof set.enabled !== "boolean") {
                    throw new Error(
                        `Set ${set.id} must define enabled`
                    );
                }

                if (
                    !set.scheduler ||
                    !Array.isArray(set.scheduler.days) ||
                    !/^([01]\d|2[0-3]):[0-5]\d$/.test(
                        set.scheduler.startTime
                    ) ||
                    !Number.isInteger(
                        set.scheduler.durationMinutes
                    ) ||
                    set.scheduler.durationMinutes < 1
                ) {
                    throw new Error(
                        `Set ${set.id} has invalid scheduler configuration`
                    );
                }

                for (const relayNumber of set.relayNumbers) {
                    if (!relayMap.has(relayNumber)) {
                        throw new Error(
                            `Unknown relay ${relayNumber}`
                        );
                    }

                    if (assigned.has(relayNumber)) {
                        throw new Error(
                            `Relay ${relayNumber} belongs to multiple sets`
                        );
                    }

                    assigned.add(relayNumber);
                }
            }
        }
    }

    function render() {
        tabsElement.innerHTML = "";
        tabContentElement.innerHTML = "";

        config.applications.forEach((application, index) => {
            const active = index === 0;

            tabsElement.insertAdjacentHTML(
                "beforeend",
                `
                <li class="nav-item" role="presentation">
                    <button
                        class="nav-link ${active ? "active" : ""}"
                        data-bs-toggle="tab"
                        data-bs-target="#panel-${escapeHtml(application.id)}"
                        type="button"
                        role="tab">
                        ${escapeHtml(application.name)}
                    </button>
                </li>
                `
            );

            const setsHtml = application.sets
                .map(set => createSetHtml(application, set))
                .join("");

            tabContentElement.insertAdjacentHTML(
                "beforeend",
                `
                <section
                    class="tab-pane fade ${active ? "show active" : ""}"
                    id="panel-${escapeHtml(application.id)}"
                    role="tabpanel">

                    <h2 class="h4 mb-3">
                        ${escapeHtml(application.name)}
                    </h2>

                    ${setsHtml}

                    <section class="controller-state-section mt-4">
                        <div
                            class="d-flex justify-content-between
                                   align-items-center mb-3">

                            <div>
                                <h3 class="h5 mb-1">
                                    Complete Controller State
                                </h3>

                                <p class="text-body-secondary small mb-0">
                                    ${
                                        config.picoAvailable
                                            ? "Latest state read from the Pico."
                                            : "Local browser state; Pico is not available."
                                    }
                                </p>
                            </div>

                            <button
                                type="button"
                                class="btn btn-outline-primary btn-sm"
                                data-action="refresh">
                                Refresh now
                            </button>
                        </div>

                        ${createGroupedControllerStateHtml()}
                    </section>
                </section>
                `
            );
        });
    }

    function createSetHtml(application, set) {
        const setKey = RelayScheduler.getSetKey(
            application.id,
            set.id
        );

        const controls = set.relayNumbers
            .map(relayNumber => {
                const relay = relayMap.get(relayNumber);
                const id =
                    `relay-${application.id}-${set.id}-${relay.number}`;

                return `
                    <div class="relay-control">
                        <div class="form-check form-switch">
                            <input
                                class="form-check-input relay-checkbox"
                                type="checkbox"
                                role="switch"
                                id="${escapeHtml(id)}"
                                data-relay-number="${relay.number}"
                                data-set-key="${escapeHtml(setKey)}"
                                ${set.enabled ? "" : "disabled"}>

                            <label
                                class="form-check-label"
                                for="${escapeHtml(id)}">

                                <span class="relay-number">
                                    #${relay.number}
                                </span>

                                <span class="relay-title">
                                    ${escapeHtml(relay.title)}
                                </span>
                            </label>
                        </div>
                    </div>
                `;
            })
            .join("");

        const weekdayControls = weekdays
            .map(day => {
                const id =
                    `schedule-day-${application.id}-${set.id}-${day.number}`;

                return `
                    <div class="form-check form-check-inline weekday-check">
                        <input
                            class="form-check-input scheduler-day"
                            type="checkbox"
                            id="${escapeHtml(id)}"
                            data-set-key="${escapeHtml(setKey)}"
                            data-weekday="${day.number}"
                            ${set.scheduler.days.includes(day.number)
                                ? "checked"
                                : ""}>

                        <label
                            class="form-check-label"
                            for="${escapeHtml(id)}"
                            title="${escapeHtml(day.name)}">
                            ${escapeHtml(day.shortName)}
                        </label>
                    </div>
                `;
            })
            .join("");

        return `
            <article
                class="card relay-set-card mb-3"
                data-set-card-key="${escapeHtml(setKey)}">

                <div
                    class="card-header d-flex flex-wrap
                           justify-content-between align-items-center gap-2">

                    <strong>${escapeHtml(set.name)}</strong>

                    <div class="form-check form-switch mb-0">
                        <input
                            class="form-check-input set-enabled-checkbox"
                            type="checkbox"
                            role="switch"
                            id="set-enabled-${escapeHtml(application.id)}-${escapeHtml(set.id)}"
                            data-set-key="${escapeHtml(setKey)}"
                            ${set.enabled ? "checked" : ""}>

                        <label
                            class="form-check-label"
                            for="set-enabled-${escapeHtml(application.id)}-${escapeHtml(set.id)}">
                            Enabled
                        </label>
                    </div>
                </div>

                <div class="card-body">
                    <div class="d-flex flex-wrap gap-4 mb-4">
                        ${controls}
                    </div>

                    <section class="set-scheduler border-top pt-3">
                        <div
                            class="d-flex flex-wrap justify-content-between
                                   align-items-center gap-2 mb-3">

                            <h4 class="h6 mb-0">Set Scheduler</h4>

                            <span
                                class="badge rounded-pill text-bg-secondary"
                                data-scheduler-status="${escapeHtml(setKey)}">
                                Not scheduled
                            </span>
                        </div>

                        <div class="row g-3 align-items-end">
                            <div class="col-12 col-xl-6">
                                <label class="form-label d-block">
                                    Days of week
                                </label>

                                <div class="weekday-container">
                                    ${weekdayControls}
                                </div>
                            </div>

                            <div class="col-6 col-md-4 col-xl-3">
                                <label class="form-label">
                                    Start time
                                </label>

                                <input
                                    class="form-control scheduler-start-time"
                                    type="time"
                                    data-set-key="${escapeHtml(setKey)}"
                                    value="${escapeHtml(set.scheduler.startTime)}">
                            </div>

                            <div class="col-6 col-md-4 col-xl-3">
                                <label class="form-label">
                                    ON duration (minutes)
                                </label>

                                <input
                                    class="form-control scheduler-duration"
                                    type="number"
                                    min="1"
                                    step="1"
                                    data-set-key="${escapeHtml(setKey)}"
                                    value="${set.scheduler.durationMinutes}">
                            </div>
                        </div>
                    </section>
                </div>
            </article>
        `;
    }

    function createGroupedControllerStateHtml() {
        return `
            <div class="controller-state-applications">
                ${
                    config.applications
                        .map(application => {
                            const setGroups = application.sets
                                .map(set => {
                                    const indicators = set.relayNumbers
                                        .map(relayNumber => `
                                            <div
                                                class="controller-state-item state-off"
                                                data-state-relay-number="${relayNumber}">

                                                <span class="controller-state-number">
                                                    ${relayNumber}
                                                </span>

                                                <span class="controller-state-value">
                                                    OFF
                                                </span>
                                            </div>
                                        `)
                                        .join("");

                                    return `
                                        <div class="controller-state-set-group">
                                            <div class="controller-state-set-title">
                                                ${escapeHtml(set.name)}
                                            </div>

                                            <div class="controller-state-set-indicators">
                                                ${indicators}
                                            </div>
                                        </div>
                                    `;
                                })
                                .join("");

                            return `
                                <article class="card controller-state-application-card">
                                    <div class="card-header controller-state-application-header">
                                        ${escapeHtml(application.name)}
                                    </div>

                                    <div class="card-body">
                                        <div class="controller-state-sets-row">
                                            ${setGroups}
                                        </div>
                                    </div>
                                </article>
                            `;
                        })
                        .join("")
                }
            </div>
        `;
    }

    function updateUi() {
        document.querySelectorAll(".relay-checkbox")
            .forEach(checkbox => {
                const relay = relayMap.get(
                    Number(checkbox.dataset.relayNumber)
                );

                const entry = setMap.get(
                    checkbox.dataset.setKey
                );

                checkbox.checked = relay.state;
                checkbox.disabled = !entry.set.enabled;
            });

        document.querySelectorAll("[data-state-relay-number]")
            .forEach(item => {
                const relay = relayMap.get(
                    Number(item.dataset.stateRelayNumber)
                );

                item.classList.toggle("state-on", relay.state);
                item.classList.toggle("state-off", !relay.state);

                item.querySelector(
                    ".controller-state-value"
                ).textContent = relay.state ? "ON" : "OFF";
            });

        updateSchedulerBadges();
    }

    function updateSchedulerBadges() {
        const now = new Date();

        for (const [setKey, entry] of setMap.entries()) {
            const badge = document.querySelector(
                `[data-scheduler-status="${CSS.escape(setKey)}"]`
            );

            if (!badge) {
                continue;
            }

            if (!entry.set.enabled) {
                badge.textContent = "Disabled";
                badge.className =
                    "badge rounded-pill text-bg-secondary";
                continue;
            }

            if (entry.set.scheduler.days.length === 0) {
                badge.textContent = "No days selected";
                badge.className =
                    "badge rounded-pill text-bg-secondary";
                continue;
            }

            const scheduledOn =
                RelayScheduler.shouldSetBeOn(
                    entry.set,
                    now
                );

            badge.textContent =
                scheduledOn ? "Scheduled ON" : "Scheduled OFF";

            badge.className =
                "badge rounded-pill " +
                (scheduledOn
                    ? "text-bg-success"
                    : "text-bg-light");
        }
    }

    function updateControllerStatus() {
        if (config.picoAvailable) {
            statusElement.textContent = "Controller online";
            statusElement.className =
                "badge rounded-pill text-bg-success";
        } else {
            statusElement.textContent = "Local preview";
            statusElement.className =
                "badge rounded-pill text-bg-warning";
        }
    }

    function updateSchedulerControlButtons() {
        const running = RelayScheduler.isRunning();

        schedulerStartButton.disabled = running;
        schedulerStopButton.disabled = !running;

        schedulerStartButton.className =
            "btn " +
            (running
                ? "btn-success active"
                : "btn-outline-success");

        schedulerStopButton.className =
            "btn " +
            (running
                ? "btn-outline-secondary"
                : "btn-secondary active");

        schedulerStartButton.textContent =
            running
                ? "Scheduler running"
                : "Start scheduler";

        schedulerStopButton.textContent =
            running
                ? "Stop scheduler"
                : "Scheduler stopped";

        schedulerStartButton.setAttribute(
            "aria-pressed",
            running ? "true" : "false"
        );

        schedulerStopButton.setAttribute(
            "aria-pressed",
            running ? "false" : "true"
        );
    }

    function showMessage(message, type = "danger") {
        messageAreaElement.innerHTML = `
            <div class="alert alert-${escapeHtml(type)}" role="alert">
                ${escapeHtml(message)}
            </div>
        `;
    }

    async function fetchWithTimeout(url, options = {}) {
        const controller = new AbortController();

        const timeoutId = window.setTimeout(
            () => controller.abort(),
            config.connectionTimeoutMs
        );

        try {
            return await fetch(url, {
                ...options,
                signal: controller.signal
            });
        } finally {
            window.clearTimeout(timeoutId);
        }
    }

    async function checkPicoAvailability() {
        if (isLocalFilePreview) {
            config.picoAvailable = false;
            return false;
        }

        try {
            const response = await fetchWithTimeout(
                "/api/relays",
                {
                    method: "GET",
                    cache: "no-store"
                }
            );

            if (!response.ok) {
                config.picoAvailable = false;
                return false;
            }

            const result = await response.json();

            const valid =
                Array.isArray(result.states) &&
                result.states.length === config.totalRelays;

            config.picoAvailable = valid;

            if (valid) {
                applyControllerStates(result.states);
            }

            return valid;

        } catch {
            config.picoAvailable = false;
            return false;
        }
    }

    function applyControllerStates(states) {
        states.forEach((state, relayNumber) => {
            relayMap.get(relayNumber).state =
                Boolean(state);
        });
    }

    async function readAllRelayStates() {
        if (!config.picoAvailable) {
            updateUi();
            updateControllerStatus();
            return config.relays.map(relay => relay.state);
        }

        const response = await fetchWithTimeout(
            "/api/relays",
            {
                method: "GET",
                cache: "no-store"
            }
        );

        if (!response.ok) {
            config.picoAvailable = false;
            throw new Error(`HTTP ${response.status}`);
        }

        const result = await response.json();

        if (
            !Array.isArray(result.states) ||
            result.states.length !== config.totalRelays
        ) {
            config.picoAvailable = false;
            throw new Error("Invalid controller response");
        }

        applyControllerStates(result.states);
        updateUi();
        updateControllerStatus();

        return result.states;
    }

    async function writeRelayState(relayNumber, state) {
        if (!config.picoAvailable) {
            relayMap.get(relayNumber).state = state;
            updateUi();
            updateControllerStatus();
            return;
        }

        const response = await fetchWithTimeout(
            `/api/relays/${relayNumber}`,
            {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ state })
            }
        );

        const result = await response.json();

        if (!response.ok) {
            config.picoAvailable = false;

            throw new Error(
                result?.error ?? `HTTP ${response.status}`
            );
        }

        relayMap.get(relayNumber).state =
            result.state;

        updateUi();
        updateControllerStatus();
    }

    async function turnOffAllRelays() {
        allOffButton.disabled = true;

        try {
            if (!config.picoAvailable) {
                await checkPicoAvailability();
            }

            await readAllRelayStates();

            for (const relay of config.relays) {
                if (relay.state) {
                    await writeRelayState(
                        relay.number,
                        false
                    );
                }
            }

            showMessage(
                "All relays have been turned OFF.",
                "success"
            );
        } catch (error) {
            showMessage(
                `Could not turn off every relay: ${error.message}`,
                "warning"
            );
        } finally {
            allOffButton.disabled = false;
        }
    }

    document.addEventListener("change", async event => {
        const setEnabled = event.target.closest(
            ".set-enabled-checkbox"
        );

        if (setEnabled) {
            const entry =
                setMap.get(setEnabled.dataset.setKey);

            entry.set.enabled = setEnabled.checked;

            RelayScheduler.saveSettings();
            updateUi();

            /*
             * Check every relay immediately after an enabled-state change.
             */
            await RelayScheduler.runNow();
            return;
        }

        const schedulerDay = event.target.closest(
            ".scheduler-day"
        );

        if (schedulerDay) {
            const entry =
                setMap.get(schedulerDay.dataset.setKey);

            const day =
                Number(schedulerDay.dataset.weekday);

            const days =
                new Set(entry.set.scheduler.days);

            if (schedulerDay.checked) {
                days.add(day);
            } else {
                days.delete(day);
            }

            entry.set.scheduler.days =
                [...days].sort();

            RelayScheduler.saveSettings();
            updateSchedulerBadges();

            await RelayScheduler.runNow();
            return;
        }

        const schedulerStart = event.target.closest(
            ".scheduler-start-time"
        );

        if (schedulerStart) {
            const entry =
                setMap.get(schedulerStart.dataset.setKey);

            entry.set.scheduler.startTime =
                schedulerStart.value;

            RelayScheduler.saveSettings();
            updateSchedulerBadges();

            await RelayScheduler.runNow();
            return;
        }

        const schedulerDuration = event.target.closest(
            ".scheduler-duration"
        );

        if (schedulerDuration) {
            const entry =
                setMap.get(
                    schedulerDuration.dataset.setKey
                );

            const duration =
                Number(schedulerDuration.value);

            if (
                Number.isInteger(duration) &&
                duration >= 1
            ) {
                entry.set.scheduler.durationMinutes =
                    duration;

                RelayScheduler.saveSettings();
                updateSchedulerBadges();

                /*
                 * This immediate full scheduler cycle fixes the case where
                 * the start time has already passed and duration is changed.
                 */
                await RelayScheduler.runNow();
            }
            return;
        }

        const relayCheckbox = event.target.closest(
            ".relay-checkbox"
        );

        if (!relayCheckbox) {
            return;
        }

        const entry =
            setMap.get(relayCheckbox.dataset.setKey);

        if (!entry.set.enabled) {
            updateUi();
            return;
        }

        const relayNumber = Number(
            relayCheckbox.dataset.relayNumber
        );

        const relay = relayMap.get(relayNumber);
        const previousState = relay.state;

        relayCheckbox.disabled = true;

        try {
            await writeRelayState(
                relayNumber,
                relayCheckbox.checked
            );
        } catch (error) {
            relay.state = previousState;
            updateUi();
            updateControllerStatus();

            showMessage(
                `Relay update failed: ${error.message}`,
                "warning"
            );
        } finally {
            relayCheckbox.disabled = !entry.set.enabled;
        }
    });

    document.addEventListener("click", async event => {
        const refreshButton = event.target.closest(
            '[data-action="refresh"]'
        );

        if (!refreshButton) {
            return;
        }

        refreshButton.disabled = true;

        try {
            if (!config.picoAvailable) {
                await checkPicoAvailability();
            }

            await readAllRelayStates();
            await RelayScheduler.runNow();

        } catch (error) {
            config.picoAvailable = false;
            updateControllerStatus();

            showMessage(
                `Pico is not available. ${error.message}`,
                "warning"
            );
        } finally {
            refreshButton.disabled = false;
        }
    });

    schedulerStartButton.addEventListener(
        "click",
        async () => {
            if (RelayScheduler.isRunning()) {
                return;
            }

            RelayScheduler.start();
            updateSchedulerControlButtons();

            showMessage(
                "Scheduler started.",
                "success"
            );
        }
    );

    schedulerStopButton.addEventListener(
        "click",
        () => {
            if (!RelayScheduler.isRunning()) {
                return;
            }

            RelayScheduler.stop();
            updateSchedulerControlButtons();

            showMessage(
                "Scheduler stopped. Manual relay controls remain available.",
                "warning"
            );
        }
    );

    allOffButton.addEventListener(
        "click",
        turnOffAllRelays
    );

    async function pollController() {
        if (
            config.picoAvailable &&
            !pollingRequestInProgress
        ) {
            pollingRequestInProgress = true;

            try {
                await readAllRelayStates();
            } catch (error) {
                config.picoAvailable = false;
                updateControllerStatus();

                console.warn(
                    "Pico polling stopped:",
                    error
                );
            } finally {
                pollingRequestInProgress = false;
            }
        }

        window.setTimeout(
            pollController,
            config.pollingIntervalMs
        );
    }

    async function start() {
        validateConfiguration();

        RelayScheduler.initialize({
            config,
            relayMap,
            checkPicoAvailability,
            readAllRelayStates,
            writeRelayState,
            updateUi,
            updateControllerStatus
        });

        titleElement.textContent = config.title;

        if (isLocalFilePreview) {
            config.picoAvailable = false;
        } else {
            statusElement.textContent =
                "Checking controller...";

            await checkPicoAvailability();
        }

        render();
        updateUi();
        updateControllerStatus();

        if (!config.picoAvailable) {
            showMessage(
                "Pico is not available. The page is running in local preview mode.",
                "info"
            );
        }

        pollController();

        /*
         * The scheduler starts in the running state by default.
         */
        RelayScheduler.start();
        updateSchedulerControlButtons();
    }

    start().catch(error => {
        config.picoAvailable = false;
        updateControllerStatus();

        showMessage(
            `Configuration or startup error: ${error.message}`
        );
    });
})();
