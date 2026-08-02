"use strict";

window.RelaySchedulerClient = (() => {
    let context = null;

    let localTimerId = null;
    let localCycleInProgress = false;
    let failoverPrepared = false;

    const WEEK_MINUTES = 7 * 24 * 60;

    function initialize(value) {
        context = value;

        /*
         * Startup precedence while no Pico is available:
         *
         * 1. Last valid scheduler configuration read from the Pico.
         * 2. Browser-local fallback configuration.
         * 3. Defaults already declared in config.js.
         */
        if (!loadCachedPicoConfiguration()) {
            RelayHub.logService.verbose(
                "SchedulerService",
                "No cached Pico scheduler configuration; loading browser fallback settings/defaults"
            );

            loadLocalSettings();
        } else {
            RelayHub.logService.verbose(
                "SchedulerService",
                "Initialized from cached Pico scheduler configuration"
            );
        }
    }

    function requireContext() {
        if (!context) {
            throw new Error(
                "Scheduler client is not initialized"
            );
        }
    }

    function setKey(applicationId, setId) {
        return `${applicationId}::${setId}`;
    }

    function isValidTime(value) {
        return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
    }

    function applySetCollection(sourceSets) {
        if (!Array.isArray(sourceSets)) {
            return false;
        }

        const sourceMap = new Map(
            sourceSets.map(item => [
                setKey(
                    item.applicationId,
                    item.setId
                ),
                item
            ])
        );

        let appliedAny = false;

        for (
            const application of
            context.config.applications
        ) {
            for (const set of application.sets) {
                const source = sourceMap.get(
                    setKey(
                        application.id,
                        set.id
                    )
                );

                if (!source) {
                    continue;
                }

                if (typeof source.enabled === "boolean") {
                    set.enabled = source.enabled;
                }

                if (Array.isArray(source.days)) {
                    set.scheduler.days =
                        source.days.filter(
                            day =>
                                Number.isInteger(day) &&
                                day >= 0 &&
                                day <= 6
                        );
                }

                if (isValidTime(source.startTime)) {
                    set.scheduler.startTime =
                        source.startTime;
                }

                if (
                    Number.isInteger(
                        source.durationMinutes
                    ) &&
                    source.durationMinutes >= 1 &&
                    source.durationMinutes <=
                        WEEK_MINUTES
                ) {
                    set.scheduler.durationMinutes =
                        source.durationMinutes;
                }

                if (
                    typeof source.scheduledState ===
                    "boolean"
                ) {
                    set.scheduler.scheduledState =
                        source.scheduledState;
                }

                appliedAny = true;
            }
        }

        return appliedAny;
    }

    function loadLocalSettings() {
        requireContext();

        try {
            const text = localStorage.getItem(
                context.config.localSchedulerStorageKey
            );

            if (!text) {
                RelayHub.logService.verbose(
                    "SchedulerStorage",
                    "No browser-local scheduler settings found"
                );

                return false;
            }

            const saved = JSON.parse(text);

            if (typeof saved.enabled === "boolean") {
                context.config.scheduler.enabled =
                    saved.enabled;
            }

            const applied = applySetCollection(saved.sets);

            RelayHub.logService.verbose(
                "SchedulerStorage",
                applied
                    ? "Loaded browser-local scheduler settings"
                    : "Browser-local scheduler settings contained no matching sets"
            );

            return applied;

        } catch (error) {
            console.warn(
                "Could not load local scheduler settings:",
                error
            );

            return false;
        }
    }

    function saveLocalSettings() {
        requireContext();

        const sets = [];

        for (
            const application of
            context.config.applications
        ) {
            for (const set of application.sets) {
                sets.push({
                    applicationId: application.id,
                    setId: set.id,
                    enabled: set.enabled,
                    days: [...set.scheduler.days],
                    startTime:
                        set.scheduler.startTime,
                    durationMinutes:
                        set.scheduler.durationMinutes
                });
            }
        }

        localStorage.setItem(
            context.config.localSchedulerStorageKey,
            JSON.stringify({
                enabled:
                    context.config.scheduler.enabled,
                sets
            })
        );

        RelayHub.logService.verbose(
            "SchedulerStorage",
            `Saved browser-local scheduler settings for ${sets.length} sets`
        );
    }

    function cachePicoConfiguration(serverConfig) {
        requireContext();

        try {
            localStorage.setItem(
                context.config.picoSchedulerCacheStorageKey,
                JSON.stringify({
                    cachedAt:
                        new Date().toISOString(),
                    enabled: serverConfig.enabled,
                    intervalSeconds:
                        serverConfig.intervalSeconds,
                    utcOffsetMinutes:
                        serverConfig.utcOffsetMinutes,
                    sets: serverConfig.sets.map(
                        item => ({
                            applicationId:
                                item.applicationId,
                            setId: item.setId,
                            enabled: item.enabled,
                            relayNumbers: [
                                ...item.relayNumbers
                            ],
                            days: [...item.days],
                            startTime:
                                item.startTime,
                            durationMinutes:
                                item.durationMinutes,
                            scheduledState:
                                item.scheduledState
                        })
                    )
                })
            );
        } catch (error) {
            console.warn(
                "Could not cache Pico scheduler configuration:",
                error
            );
        }
    }

    function loadCachedPicoConfiguration() {
        requireContext();

        try {
            const text = localStorage.getItem(
                context.config.picoSchedulerCacheStorageKey
            );

            if (!text) {
                return false;
            }

            const cached = JSON.parse(text);

            if (typeof cached.enabled === "boolean") {
                context.config.scheduler.enabled =
                    cached.enabled;
            }

            if (
                Number.isInteger(
                    cached.intervalSeconds
                )
            ) {
                context.config.scheduler.intervalSeconds =
                    cached.intervalSeconds;
            }

            if (
                Number.isInteger(
                    cached.utcOffsetMinutes
                )
            ) {
                context.config.scheduler.utcOffsetMinutes =
                    cached.utcOffsetMinutes;
            }

            const applied =
                applySetCollection(cached.sets);

            if (applied) {
                console.info(
                    "Loaded cached Pico scheduler configuration",
                    cached.cachedAt ?? ""
                );
            }

            return applied;

        } catch (error) {
            console.warn(
                "Could not load cached Pico scheduler configuration:",
                error
            );

            return false;
        }
    }

    function applyServerConfig(serverConfig) {
        context.config.scheduler.enabled =
            serverConfig.enabled;

        context.config.scheduler.intervalSeconds =
            serverConfig.intervalSeconds;

        context.config.scheduler.utcOffsetMinutes =
            serverConfig.utcOffsetMinutes;

        context.config.scheduler.timeValid =
            serverConfig.timeValid;

        context.config.scheduler.timeSynchronized =
            serverConfig.timeSynchronized;

        context.config.scheduler.dateTime =
            serverConfig.dateTime;

        applySetCollection(serverConfig.sets);

        /*
         * Every valid server read refreshes the browser failover cache.
         */
        cachePicoConfiguration(serverConfig);

        RelayHub.logService.verbose(
            "SchedulerService",
            `Loaded Pico scheduler configuration: ${serverConfig.enabled ? "running" : "stopped"}, ${serverConfig.sets.length} sets`
        );

        failoverPrepared = false;
    }

    async function load() {
        requireContext();

        if (!context.config.picoAvailable) {
            updateLocalScheduledStates();
            return context.config.scheduler;
        }

        const result = await context.apiJson(
            "/api/scheduler",
            { method: "GET" }
        );

        applyServerConfig(result);
        return result;
    }

    async function setEnabled(enabled) {
        requireContext();

        if (!context.config.picoAvailable) {
            context.config.scheduler.enabled = enabled;
            saveLocalSettings();

            if (enabled) {
                startLocal();
            } else {
                stopLocal();
            }

            return context.config.scheduler;
        }

        const result = await context.apiJson(
            "/api/scheduler",
            {
                method: "PUT",
                body: { enabled }
            }
        );

        applyServerConfig(result);
        stopLocal();

        return result;
    }

    async function updateSet(
        applicationId,
        setId,
        values
    ) {
        requireContext();

        if (!context.config.picoAvailable) {
            saveLocalSettings();
            await runLocalNow();
            return values;
        }

        const result = await context.apiJson(
            `/api/scheduler/sets/${applicationId}/${setId}`,
            {
                method: "PUT",
                body: values
            }
        );

        await load();
        stopLocal();

        return result;
    }

    async function runNow() {
        requireContext();

        if (!context.config.picoAvailable) {
            return runLocalNow();
        }

        const result = await context.apiJson(
            "/api/scheduler/run",
            { method: "POST" }
        );

        await context.readAllRelayStates();
        await load();
        stopLocal();

        return result;
    }

    async function synchronizeTimeFromBrowser() {
        requireContext();

        if (!context.config.picoAvailable) {
            return null;
        }

        const now = new Date();

        const localIso = [
            now.getFullYear(),
            String(now.getMonth() + 1).padStart(2, "0"),
            String(now.getDate()).padStart(2, "0")
        ].join("-") +
        "T" +
        [
            String(now.getHours()).padStart(2, "0"),
            String(now.getMinutes()).padStart(2, "0"),
            String(now.getSeconds()).padStart(2, "0")
        ].join(":");

        const utcOffsetMinutes =
            -now.getTimezoneOffset();

        const result = await context.apiJson(
            "/api/time",
            {
                method: "PUT",
                body: {
                    dateTime: localIso,
                    utcOffsetMinutes
                }
            }
        );

        await load();
        return result;
    }

    function minutesFromTime(timeText) {
        const [hours, minutes] =
            timeText.split(":").map(Number);

        return (hours * 60) + minutes;
    }

    function shouldSetBeOn(
        set,
        now = new Date()
    ) {
        if (
            !context.config.scheduler.enabled ||
            !set.enabled ||
            set.scheduler.days.length === 0
        ) {
            return false;
        }

        const currentWeekMinute =
            (now.getDay() * 1440) +
            (now.getHours() * 60) +
            now.getMinutes();

        const startMinute =
            minutesFromTime(
                set.scheduler.startTime
            );

        for (const day of set.scheduler.days) {
            const scheduledStart =
                (day * 1440) + startMinute;

            const elapsed =
                (
                    currentWeekMinute -
                    scheduledStart
                ) % WEEK_MINUTES;

            const normalizedElapsed =
                elapsed < 0
                    ? elapsed + WEEK_MINUTES
                    : elapsed;

            if (
                normalizedElapsed <
                set.scheduler.durationMinutes
            ) {
                return true;
            }
        }

        return false;
    }

    function updateLocalScheduledStates(
        now = new Date()
    ) {
        requireContext();

        for (
            const application of
            context.config.applications
        ) {
            for (const set of application.sets) {
                set.scheduler.scheduledState =
                    shouldSetBeOn(set, now);
            }
        }
    }

    async function runLocalCycle() {
        requireContext();

        RelayHub.logService.verbose(
            "BrowserScheduler",
            "Evaluating browser fallback schedules"
        );

        if (
            context.config.picoAvailable ||
            !context.config.scheduler.enabled ||
            localCycleInProgress
        ) {
            return {
                executed: false,
                reason:
                    context.config.picoAvailable
                        ? "Pico scheduler is active"
                        : "Local scheduler is stopped",
                changedRelays: []
            };
        }

        localCycleInProgress = true;

        try {
            const changedRelays = [];
            const now = new Date();

            updateLocalScheduledStates(now);

            for (
                const application of
                context.config.applications
            ) {
                for (const set of application.sets) {
                    const targetState =
                        shouldSetBeOn(set, now);

                    for (
                        const relayNumber of
                        set.relayNumbers
                    ) {
                        const relay =
                            context.relayMap.get(
                                relayNumber
                            );

                        if (
                            relay.state !==
                            targetState
                        ) {
                            await context.writeRelayState(
                                relayNumber,
                                targetState
                            );

                            changedRelays.push(
                                relayNumber
                            );
                        }
                    }
                }
            }

            context.updateUi();

            RelayHub.logService.verbose(
                "BrowserScheduler",
                changedRelays.length > 0
                    ? `Local scheduler cycle completed; changed relays: ${changedRelays.join(", ")}`
                    : "Local scheduler cycle completed; no relay changes required"
            );

            return {
                executed: true,
                reason: null,
                mode: "browser",
                changedRelays
            };

        } finally {
            localCycleInProgress = false;
        }
    }

    async function runLocalNow() {
        return runLocalCycle();
    }

    function startLocal() {
        requireContext();

        if (
            context.config.picoAvailable ||
            !context.config.scheduler.enabled
        ) {
            stopLocal();
            return;
        }

        if (localTimerId !== null) {
            return;
        }

        RelayHub.logService.verbose(
            "BrowserScheduler",
            `Browser fallback scheduler started; interval ${context.config.localSchedulerIntervalMs / 1000} seconds`
        );

        runLocalNow().catch(error => {
            console.warn(
                "Local scheduler cycle failed:",
                error
            );
        });

        localTimerId = window.setInterval(
            () => {
                runLocalCycle().catch(error => {
                    console.warn(
                        "Local scheduler cycle failed:",
                        error
                    );
                });
            },
            context.config.localSchedulerIntervalMs
        );
    }

    function stopLocal() {
        if (localTimerId !== null) {
            window.clearInterval(localTimerId);
            localTimerId = null;

            RelayHub.logService.verbose(
                "BrowserScheduler",
                "Browser fallback scheduler stopped"
            );
        }
    }

    function prepareBrowserFailover() {
        requireContext();

        if (context.config.picoAvailable) {
            stopLocal();
            failoverPrepared = false;
            return;
        }

        /*
         * The most recent valid Pico configuration is preferred.
         * Browser-local settings/defaults are used only when no Pico cache
         * exists in this browser.
         */
        if (!failoverPrepared) {
            const loadedCachedPico =
                loadCachedPicoConfiguration();

            if (loadedCachedPico) {
                RelayHub.logService.warning(
                    "BrowserScheduler",
                    "Pico unavailable; failover prepared from latest cached Pico configuration"
                );
            } else {
                RelayHub.logService.warning(
                    "BrowserScheduler",
                    "Pico unavailable; no Pico cache found, using browser settings/defaults"
                );

                loadLocalSettings();
            }

            failoverPrepared = true;
        }

        if (context.config.scheduler.enabled) {
            startLocal();
        } else {
            stopLocal();
        }

        updateLocalScheduledStates();
        context.updateUi();
    }

    function useCorrectExecutionMode() {
        requireContext();

        if (context.config.picoAvailable) {
            stopLocal();
            failoverPrepared = false;
        } else {
            prepareBrowserFailover();
        }
    }

    function isRunning() {
        requireContext();
        return context.config.scheduler.enabled;
    }

    function executionMode() {
        requireContext();

        if (context.config.picoAvailable) {
            return "pico";
        }

        return localTimerId !== null
            ? "browser"
            : "stopped";
    }

    return {
        initialize,
        load,
        setEnabled,
        updateSet,
        runNow,
        synchronizeTimeFromBrowser,
        isRunning,
        executionMode,
        useCorrectExecutionMode,
        prepareBrowserFailover,
        saveLocalSettings,
        shouldSetBeOn
    };
})();
