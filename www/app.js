"use strict";

(() => {
    const config = window.RELAY_UI_CONFIG;

    if (!config) {
        throw new Error("RELAY_UI_CONFIG was not loaded");
    }

    const relayMap = new Map(
        config.relays.map(relay => [relay.number, relay])
    );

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

    function getSet(
        applicationId,
        setId
    ) {
        const application =
            config.applications.find(
                item => item.id === applicationId
            );

        return application?.sets.find(
            item => item.id === setId
        );
    }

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

    async function fetchWithTimeout(
        url,
        options = {}
    ) {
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

    async function apiJson(
        url,
        {
            method = "GET",
            body = undefined
        } = {}
    ) {
        const options = {
            method,
            cache: "no-store",
            headers: {}
        };

        if (body !== undefined) {
            options.headers["Content-Type"] =
                "application/json";

            options.body = JSON.stringify(body);
        }

        const startedAt = performance.now();

        RelayHub.logService.verbose(
            "PicoApi",
            `${method} ${url}`
        );

        let response;

        try {
            response = await fetchWithTimeout(
                url,
                options
            );
        } catch (error) {
            RelayHub.logService.error(
                "PicoApi",
                `${method} ${url} failed: ${error.message}`
            );
            throw error;
        }

        const elapsed =
            Math.round(performance.now() - startedAt);

        if (elapsed > 1500) {
            RelayHub.logService.warning(
                "PicoApi",
                `${method} ${url} took ${elapsed} ms`
            );
        }

        let result = null;

        try {
            result = await response.json();
        } catch {
            result = null;
        }

        if (!response.ok) {
            const message =
                result?.error ??
                `HTTP ${response.status}`;

            RelayHub.logService.error(
                "PicoApi",
                `${method} ${url}: ${message}`
            );

            throw new Error(message);
        }

        RelayHub.logService.verbose(
            "PicoApi",
            `${method} ${url} completed`
        );

        return result;
    }

    async function checkPicoAvailability() {
        RelayHub.logService.verbose(
            "Controller",
            "Checking Pico availability"
        );

        if (isLocalFilePreview) {
            config.picoAvailable = false;
            return false;
        }

        try {
            const result = await apiJson(
                "/api/relays"
            );

            const valid =
                Array.isArray(result.states) &&
                result.states.length ===
                    config.totalRelays;

            config.picoAvailable = valid;

            if (valid) {
                RelayHub.logService.verbose(
                    "Controller",
                    `Pico available; received ${result.states.length} relay states`
                );

                RelayHub.controllerManager.setMode(
                    RelayHub.ControllerMode.CONNECTED,
                    "Pico API is reachable"
                );
                applyRelayStates(result.states);
            }

            return valid;

        } catch (error) {
            config.picoAvailable = false;

            const cached =
                localStorage.getItem(
                    config.picoSchedulerCacheStorageKey
                );

            RelayHub.controllerManager.setMode(
                cached
                    ? RelayHub.ControllerMode.FAILOVER
                    : RelayHub.ControllerMode.PREVIEW,
                error?.message || "Pico is unavailable"
            );

            return false;
        }
    }

    function applyRelayStates(states) {
        states.forEach((state, relayNumber) => {
            relayMap.get(relayNumber).state =
                Boolean(state);
        });
    }

    async function readAllRelayStates() {
        if (!config.picoAvailable) {
            RelayHub.logService.verbose(
                "RelayService",
                "Using browser-local relay states"
            );
            updateUi();
            return config.relays.map(
                relay => relay.state
            );
        }

        const result = await apiJson(
            "/api/relays"
        );

        if (
            !Array.isArray(result.states) ||
            result.states.length !==
                config.totalRelays
        ) {
            throw new Error(
                "Invalid controller response"
            );
        }

        applyRelayStates(result.states);

        const onCount = result.states.filter(Boolean).length;

        RelayHub.logService.verbose(
            "RelayService",
            `Synchronized ${result.states.length} relays from Pico; ${onCount} ON`
        );

        updateUi();

        return result.states;
    }

    async function writeRelayState(
        relayNumber,
        state
    ) {
        if (!config.picoAvailable) {
            relayMap.get(relayNumber).state =
                state;

            RelayHub.logService.verbose(
                "RelayService",
                `Local relay ${relayNumber} -> ${state ? "ON" : "OFF"}`
            );

            updateUi();
            return;
        }

        RelayHub.logService.verbose(
            "RelayService",
            `Requesting Pico relay ${relayNumber} -> ${state ? "ON" : "OFF"}`
        );

        const result = await apiJson(
            `/api/relays/${relayNumber}`,
            {
                method: "PUT",
                body: { state }
            }
        );

        relayMap.get(relayNumber).state =
            result.state;

        RelayHub.logService.verbose(
            "RelayService",
            `Relay ${relayNumber} -> ` +
            (result.state ? "ON" : "OFF")
        );

        updateUi();
    }

    function render() {
        tabsElement.innerHTML = "";
        tabContentElement.innerHTML = "";

        config.applications.forEach(
            (application, index) => {
                const active = index === 0;

                tabsElement.insertAdjacentHTML(
                    "beforeend",
                    createTabHtml(
                        application,
                        active
                    )
                );

                tabContentElement.insertAdjacentHTML(
                    "beforeend",
                    createPanelHtml(
                        application,
                        active
                    )
                );
            }
        );
    }

    function createTabHtml(
        application,
        active
    ) {
        return `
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
        `;
    }

    function createPanelHtml(
        application,
        active
    ) {
        const setsHtml = application.sets
            .map(set =>
                createSetHtml(application, set)
            )
            .join("");

        return `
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

                    ${createControllerStateCards()}
                </section>
            </section>
        `;
    }

    function createSetHtml(application, set) {
        const relayControls = set.relayNumbers
            .map(relayNumber => {
                const relay = relayMap.get(relayNumber);

                return `
                    <div class="relay-control">
                        <div class="form-check form-switch">
                            <input
                                class="form-check-input relay-checkbox"
                                type="checkbox"
                                role="switch"
                                data-application-id="${escapeHtml(application.id)}"
                                data-set-id="${escapeHtml(set.id)}"
                                data-relay-number="${relay.number}"
                                ${set.enabled ? "" : "disabled"}>

                            <label class="form-check-label">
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

        const dayControls = weekdays
            .map(day => `
                <div class="form-check form-check-inline weekday-check">
                    <input
                        class="form-check-input scheduler-day"
                        type="checkbox"
                        data-application-id="${escapeHtml(application.id)}"
                        data-set-id="${escapeHtml(set.id)}"
                        data-weekday="${day.number}"
                        ${set.scheduler.days.includes(day.number)
                            ? "checked"
                            : ""}>

                    <label
                        class="form-check-label"
                        title="${escapeHtml(day.name)}">
                        ${escapeHtml(day.shortName)}
                    </label>
                </div>
            `)
            .join("");

        return `
            <article
                class="card relay-set-card mb-3 ${set.enabled ? "" : "set-disabled"}"
                data-set-card
                data-application-id="${escapeHtml(application.id)}"
                data-set-id="${escapeHtml(set.id)}">

                <div
                    class="card-header d-flex flex-wrap
                           justify-content-between align-items-center gap-2">

                    <strong>${escapeHtml(set.name)}</strong>

                    <div class="form-check form-switch mb-0">
                        <input
                            class="form-check-input set-enabled-checkbox"
                            type="checkbox"
                            role="switch"
                            data-application-id="${escapeHtml(application.id)}"
                            data-set-id="${escapeHtml(set.id)}"
                            ${set.enabled ? "checked" : ""}>

                        <label class="form-check-label">
                            Enabled
                        </label>
                    </div>
                </div>

                <div
                    class="card-body"
                    data-set-body
                    ${set.enabled ? "" : "hidden"}>

                    <div class="d-flex flex-wrap gap-4 mb-4">
                        ${relayControls}
                    </div>

                    <section class="set-scheduler border-top pt-3">
                        <div
                            class="d-flex flex-wrap justify-content-between
                                   align-items-center gap-2 mb-3">

                            <h4 class="h6 mb-0">
                                Pico Scheduler
                            </h4>

                            <span
                                class="badge rounded-pill text-bg-secondary"
                                data-scheduler-status="${escapeHtml(application.id)}::${escapeHtml(set.id)}">
                                Not scheduled
                            </span>
                        </div>

                        <div class="row g-3 align-items-end">
                            <div class="col-12 col-xl-6">
                                <label class="form-label d-block">
                                    Days of week
                                </label>

                                <div class="weekday-container">
                                    ${dayControls}
                                </div>
                            </div>

                            <div class="col-6 col-md-4 col-xl-3">
                                <label class="form-label">
                                    Start time
                                </label>

                                <input
                                    class="form-control scheduler-start-time"
                                    type="time"
                                    data-application-id="${escapeHtml(application.id)}"
                                    data-set-id="${escapeHtml(set.id)}"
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
                                    max="10080"
                                    step="1"
                                    data-application-id="${escapeHtml(application.id)}"
                                    data-set-id="${escapeHtml(set.id)}"
                                    value="${set.scheduler.durationMinutes}">
                            </div>
                        </div>
                    </section>
                </div>
            </article>
        `;
    }

    function createControllerStateCards() {
        return `
            <div class="controller-state-applications">
                ${
                    config.applications
                        .map(application => {
                            const setRows =
                                application.sets
                                    .map(set => {
                                        const indicators =
                                            set.relayNumbers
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
                                            <div
                                                class="controller-state-set-group ${set.enabled ? "" : "controller-state-set-disabled"}"
                                                data-controller-state-set
                                                data-application-id="${escapeHtml(application.id)}"
                                                data-set-id="${escapeHtml(set.id)}">

                                                <div class="controller-state-set-title">
                                                    <span>
                                                        ${escapeHtml(set.name)}
                                                    </span>

                                                    <span
                                                        class="controller-state-disabled-label"
                                                        ${set.enabled ? "hidden" : ""}>
                                                        Disabled
                                                    </span>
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
                                            ${setRows}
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
        document.querySelectorAll(
            ".relay-checkbox"
        ).forEach(checkbox => {
            const relay = relayMap.get(
                Number(checkbox.dataset.relayNumber)
            );

            const set = getSet(
                checkbox.dataset.applicationId,
                checkbox.dataset.setId
            );

            checkbox.checked = relay.state;
            checkbox.disabled = !set.enabled;
        });

        document.querySelectorAll(
            "[data-set-card]"
        ).forEach(card => {
            const set = getSet(
                card.dataset.applicationId,
                card.dataset.setId
            );

            const body = card.querySelector(
                "[data-set-body]"
            );

            card.classList.toggle(
                "set-disabled",
                !set.enabled
            );

            if (body) {
                body.hidden = !set.enabled;
            }
        });

        document.querySelectorAll(
            "[data-controller-state-set]"
        ).forEach(group => {
            const set = getSet(
                group.dataset.applicationId,
                group.dataset.setId
            );

            group.classList.toggle(
                "controller-state-set-disabled",
                !set.enabled
            );

            const label = group.querySelector(
                ".controller-state-disabled-label"
            );

            if (label) {
                label.hidden = set.enabled;
            }
        });

        document.querySelectorAll(
            "[data-state-relay-number]"
        ).forEach(item => {
            const relay = relayMap.get(
                Number(
                    item.dataset.stateRelayNumber
                )
            );

            item.classList.toggle(
                "state-on",
                relay.state
            );

            item.classList.toggle(
                "state-off",
                !relay.state
            );

            item.querySelector(
                ".controller-state-value"
            ).textContent =
                relay.state ? "ON" : "OFF";
        });

        updateSchedulerBadges();
        updateSchedulerButtons();
        updateControllerStatus();
    }

    function updateSchedulerBadges() {
        for (const application of config.applications) {
            for (const set of application.sets) {
                const badge = document.querySelector(
                    `[data-scheduler-status="${CSS.escape(
                        `${application.id}::${set.id}`
                    )}"]`
                );

                if (!badge) {
                    continue;
                }

                if (!set.enabled) {
                    badge.textContent = "Disabled";
                    badge.className =
                        "badge rounded-pill text-bg-secondary";
                } else if (
                    set.scheduler.days.length === 0
                ) {
                    badge.textContent =
                        "No days selected";

                    badge.className =
                        "badge rounded-pill text-bg-secondary";
                } else if (
                    set.scheduler.scheduledState
                ) {
                    badge.textContent =
                        "Scheduled ON";

                    badge.className =
                        "badge rounded-pill text-bg-success";
                } else {
                    badge.textContent =
                        "Scheduled OFF";

                    badge.className =
                        "badge rounded-pill text-bg-light";
                }
            }
        }
    }

    function updateSchedulerButtons() {
        const running =
            RelaySchedulerClient.isRunning();

        const mode =
            RelaySchedulerClient.executionMode();

        schedulerStartButton.disabled = running;
        schedulerStopButton.disabled = !running;

        if (running && mode === "pico") {
            schedulerStartButton.textContent =
                "Pico scheduler running";
        } else if (
            running &&
            mode === "browser"
        ) {
            schedulerStartButton.textContent =
                "Browser scheduler running";
        } else {
            schedulerStartButton.textContent =
                "Start scheduler";
        }

        schedulerStartButton.className =
            "btn " +
            (running
                ? "btn-success active"
                : "btn-outline-success");

        schedulerStopButton.textContent =
            running
                ? "Stop scheduler"
                : "Scheduler stopped";

        schedulerStopButton.className =
            "btn " +
            (running
                ? "btn-outline-secondary"
                : "btn-secondary active");
    }

    function updateControllerStatus() {
        if (config.picoAvailable) {
            const timeSuffix =
                config.scheduler.timeValid
                    ? ""
                    : " / time not set";

            statusElement.textContent =
                "Controller online" + timeSuffix;

            statusElement.className =
                "badge rounded-pill " +
                (
                    config.scheduler.timeValid
                        ? "text-bg-success"
                        : "text-bg-warning"
                );
        } else {
            statusElement.textContent =
                "Local preview";

            statusElement.className =
                "badge rounded-pill text-bg-warning";
        }

        RelayHub.statusBar.render();
    }

    function showMessage(
        message,
        type = "danger"
    ) {
        messageAreaElement.innerHTML = `
            <div
                class="alert alert-${escapeHtml(type)}"
                role="alert">
                ${escapeHtml(message)}
            </div>
        `;

        if (type === "danger") {
            RelayHub.logService.error(
                "Application",
                message
            );
        } else if (type === "warning") {
            RelayHub.logService.warning(
                "Application",
                message
            );
        } else {
            RelayHub.logService.verbose(
                "Application",
                message
            );
        }
    }

    async function updateSetFromInput(
        element,
        values
    ) {
        const applicationId =
            element.dataset.applicationId;

        const setId =
            element.dataset.setId;

        const set = getSet(
            applicationId,
            setId
        );

        Object.assign(
            set.scheduler,
            values.scheduler ?? {}
        );

        if ("enabled" in values) {
            set.enabled = values.enabled;
        }

        RelaySchedulerClient.saveLocalSettings();

        await RelaySchedulerClient.updateSet(
            applicationId,
            setId,
            {
                enabled: set.enabled,
                days: [...set.scheduler.days],
                startTime:
                    set.scheduler.startTime,
                durationMinutes:
                    set.scheduler.durationMinutes
            }
        );

        await readAllRelayStates();
        updateUi();
    }

    document.addEventListener(
        "change",
        async event => {
            try {
                const enabled =
                    event.target.closest(
                        ".set-enabled-checkbox"
                    );

                if (enabled) {
                    const set = getSet(
                        enabled.dataset.applicationId,
                        enabled.dataset.setId
                    );

                    RelayHub.logService.verbose(
                        "SchedulerService",
                        `${set.name} ${enabled.checked ? "enabled and expanded" : "disabled and collapsed"}`
                    );

                    await updateSetFromInput(
                        enabled,
                        {
                            enabled:
                                enabled.checked
                        }
                    );
                    return;
                }

                const day =
                    event.target.closest(
                        ".scheduler-day"
                    );

                if (day) {
                    const set = getSet(
                        day.dataset.applicationId,
                        day.dataset.setId
                    );

                    const dayNumber =
                        Number(day.dataset.weekday);

                    const values =
                        new Set(
                            set.scheduler.days
                        );

                    if (day.checked) {
                        values.add(dayNumber);
                    } else {
                        values.delete(dayNumber);
                    }

                    set.scheduler.days =
                        [...values].sort();

                    await updateSetFromInput(
                        day,
                        {
                            scheduler: {
                                days:
                                    set.scheduler.days
                            }
                        }
                    );
                    return;
                }

                const start =
                    event.target.closest(
                        ".scheduler-start-time"
                    );

                if (start) {
                    await updateSetFromInput(
                        start,
                        {
                            scheduler: {
                                startTime:
                                    start.value
                            }
                        }
                    );
                    return;
                }

                const duration =
                    event.target.closest(
                        ".scheduler-duration"
                    );

                if (duration) {
                    const value =
                        Number(duration.value);

                    if (
                        !Number.isInteger(value) ||
                        value < 1
                    ) {
                        throw new Error(
                            "Duration must be a positive integer"
                        );
                    }

                    await updateSetFromInput(
                        duration,
                        {
                            scheduler: {
                                durationMinutes:
                                    value
                            }
                        }
                    );
                    return;
                }

                const relayCheckbox =
                    event.target.closest(
                        ".relay-checkbox"
                    );

                if (relayCheckbox) {
                    await writeRelayState(
                        Number(
                            relayCheckbox.dataset
                                .relayNumber
                        ),
                        relayCheckbox.checked
                    );
                }

            } catch (error) {
                showMessage(
                    error.message,
                    "warning"
                );

                await RelaySchedulerClient.load()
                    .catch(() => {});

                render();
                updateUi();
            }
        }
    );

    document.addEventListener(
        "click",
        async event => {
            const refresh =
                event.target.closest(
                    '[data-action="refresh"]'
                );

            if (!refresh) {
                return;
            }

            refresh.disabled = true;

            try {
                if (!config.picoAvailable) {
                    await checkPicoAvailability();
                }

                await RelaySchedulerClient.load();
                await readAllRelayStates();
                render();
                updateUi();

                RelayHub.logService.verbose(
                    "PollingService",
                    `Synchronization cycle completed in ${Math.round(
                        performance.now() - pollStartedAt
                    )} ms`
                );

            } catch (error) {
                showMessage(
                    error.message,
                    "warning"
                );
            } finally {
                refresh.disabled = false;
            }
        }
    );

    schedulerStartButton.addEventListener(
        "click",
        async () => {
            try {
                RelayHub.logService.verbose(
                    "SchedulerService",
                    "Start scheduler requested"
                );

                await RelaySchedulerClient
                    .setEnabled(true);

                RelaySchedulerClient
                    .useCorrectExecutionMode();

                await RelaySchedulerClient.runNow();

                render();
                updateUi();

                const mode =
                    RelaySchedulerClient.executionMode();

                showMessage(
                    mode === "pico"
                        ? "Pico scheduler started."
                        : "Browser fallback scheduler started.",
                    "success"
                );
            } catch (error) {
                showMessage(
                    error.message,
                    "warning"
                );
            }
        }
    );

    schedulerStopButton.addEventListener(
        "click",
        async () => {
            try {
                RelayHub.logService.verbose(
                    "SchedulerService",
                    "Stop scheduler requested"
                );

                await RelaySchedulerClient
                    .setEnabled(false);

                RelaySchedulerClient
                    .useCorrectExecutionMode();

                updateUi();

                showMessage(
                    config.picoAvailable
                        ? "Pico scheduler stopped. Current relay states were left unchanged."
                        : "Browser fallback scheduler stopped. Current local relay states were left unchanged.",
                    "warning"
                );
            } catch (error) {
                showMessage(
                    error.message,
                    "warning"
                );
            }
        }
    );

    allOffButton.addEventListener(
        "click",
        async () => {
            allOffButton.disabled = true;

            try {
                RelayHub.logService.verbose(
                    "RelayService",
                    "Turn OFF all relays requested"
                );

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
                    "All relays have been turned OFF. Stop the scheduler first if they must remain OFF.",
                    "success"
                );
            } catch (error) {
                showMessage(
                    error.message,
                    "warning"
                );
            } finally {
                allOffButton.disabled = false;
            }
        }
    );

    async function pollController() {
        if (!pollingRequestInProgress) {
            pollingRequestInProgress = true;

            const pollStartedAt = performance.now();

            RelayHub.logService.verbose(
                "PollingService",
                config.picoAvailable
                    ? "Starting Pico synchronization cycle"
                    : "Starting Pico reconnection check"
            );

            try {
                if (!config.picoAvailable) {
                    const reconnected =
                        await checkPicoAvailability();

                    if (reconnected) {
                        /*
                         * The Pico is authoritative whenever available.
                         * Stop browser scheduling and load server state.
                         */
                        RelaySchedulerClient
                            .useCorrectExecutionMode();

                        await RelaySchedulerClient.load();
                        await readAllRelayStates();

                        if (
                            !config.scheduler.timeValid
                        ) {
                            await RelaySchedulerClient
                                .synchronizeTimeFromBrowser();

                            await RelaySchedulerClient.load();
                        }

                        render();
                    }
                } else {
                    /*
                     * Frequent synchronization is required because another
                     * browser may change relay state or scheduler settings.
                     */
                    await Promise.all([
                        readAllRelayStates(),
                        RelaySchedulerClient.load()
                    ]);
                }

                RelaySchedulerClient
                    .useCorrectExecutionMode();

                updateUi();

                RelayHub.logService.verbose(
                    "PollingService",
                    `Synchronization cycle completed in ${Math.round(
                        performance.now() - pollStartedAt
                    )} ms`
                );

            } catch (error) {
                config.picoAvailable = false;

                /*
                 * Continue scheduling locally after communication failure.
                 */
                RelaySchedulerClient
                    .prepareBrowserFailover();

                updateControllerStatus();
                updateSchedulerButtons();

                console.warn(
                    "Controller synchronization failed; " +
                    "browser scheduler fallback is active:",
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
        RelayHub.logView.initialize();

        RelayHub.statusBar.initialize(
            document.getElementById(
                "timezone-notice"
            ),
            config
        );

        RelayHub.logService.verbose(
            "Application",
            "RelayHub browser application starting"
        );

        validateConfiguration();

        RelaySchedulerClient.initialize({
            config,
            relayMap,
            apiJson,
            readAllRelayStates,
            writeRelayState,
            updateUi
        });

        titleElement.textContent =
            config.title;

        await checkPicoAvailability();

        if (!config.picoAvailable) {
            const cached =
                localStorage.getItem(
                    config.picoSchedulerCacheStorageKey
                );

            RelayHub.controllerManager.setMode(
                cached
                    ? RelayHub.ControllerMode.FAILOVER
                    : RelayHub.ControllerMode.PREVIEW,
                cached
                    ? "Using cached Pico configuration"
                    : "No cached Pico configuration"
            );
        }

        if (config.picoAvailable) {
            await RelaySchedulerClient.load();

            if (!config.scheduler.timeValid) {
                await RelaySchedulerClient
                    .synchronizeTimeFromBrowser();

                await RelaySchedulerClient.load();
            }
        }

        if (config.picoAvailable) {
            RelaySchedulerClient
                .useCorrectExecutionMode();
        } else {
            RelaySchedulerClient
                .prepareBrowserFailover();
        }

        render();
        updateUi();

        if (!config.picoAvailable) {
            showMessage(
                "Pico is not available. The browser scheduler is running as the fallback scheduler while this page remains open.",
                "info"
            );
        } else if (!config.scheduler.timeValid) {
            showMessage(
                "The Pico clock is not valid. Scheduling is paused until time is synchronized.",
                "warning"
            );
        }

        RelayHub.logService.verbose(
            "Application",
            "Startup completed"
        );

        pollController();
    }

    start().catch(error => {
        config.picoAvailable = false;
        updateControllerStatus();

        showMessage(
            `Startup error: ${error.message}`
        );
    });
})();
