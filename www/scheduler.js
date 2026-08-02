"use strict";

window.RelayScheduler = (() => {
    let context = null;
    let cycleInProgress = false;
    let timerId = null;

    function initialize(schedulerContext) {
        context = schedulerContext;
        loadSettings();
    }

    function getSetKey(applicationId, setId) {
        return `${applicationId}::${setId}`;
    }

    function isValidTime(value) {
        return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
    }

    function loadSettings() {
        if (!context) {
            return;
        }

        try {
            const stored = localStorage.getItem(
                context.config.schedulerStorageKey
            );

            if (!stored) {
                return;
            }

            const savedSets = JSON.parse(stored);

            for (const application of context.config.applications) {
                for (const set of application.sets) {
                    const key = getSetKey(
                        application.id,
                        set.id
                    );

                    const saved = savedSets[key];

                    if (!saved) {
                        continue;
                    }

                    if (typeof saved.enabled === "boolean") {
                        set.enabled = saved.enabled;
                    }

                    if (Array.isArray(saved.days)) {
                        set.scheduler.days = saved.days.filter(
                            day =>
                                Number.isInteger(day) &&
                                day >= 0 &&
                                day <= 6
                        );
                    }

                    if (isValidTime(saved.startTime)) {
                        set.scheduler.startTime =
                            saved.startTime;
                    }

                    if (
                        Number.isInteger(saved.durationMinutes) &&
                        saved.durationMinutes >= 1
                    ) {
                        set.scheduler.durationMinutes =
                            saved.durationMinutes;
                    }
                }
            }
        } catch (error) {
            console.warn(
                "Could not load scheduler settings:",
                error
            );
        }
    }

    function saveSettings() {
        if (!context) {
            return;
        }

        const savedSets = {};

        for (const application of context.config.applications) {
            for (const set of application.sets) {
                savedSets[
                    getSetKey(application.id, set.id)
                ] = {
                    enabled: set.enabled,
                    days: [...set.scheduler.days],
                    startTime: set.scheduler.startTime,
                    durationMinutes:
                        set.scheduler.durationMinutes
                };
            }
        }

        localStorage.setItem(
            context.config.schedulerStorageKey,
            JSON.stringify(savedSets)
        );
    }

    function minutesFromTime(timeText) {
        const [hours, minutes] =
            timeText.split(":").map(Number);

        return (hours * 60) + minutes;
    }

    function startOfLocalDay(date) {
        return new Date(
            date.getFullYear(),
            date.getMonth(),
            date.getDate()
        );
    }

    function getScheduleWindowForDay(set, dayDate) {
        if (!set.scheduler.days.includes(dayDate.getDay())) {
            return null;
        }

        const start = startOfLocalDay(dayDate);
        start.setMinutes(
            minutesFromTime(set.scheduler.startTime)
        );

        const end = new Date(
            start.getTime() +
            (set.scheduler.durationMinutes * 60000)
        );

        return { start, end };
    }

    function shouldSetBeOn(set, now = new Date()) {
        if (!set.enabled || set.scheduler.days.length === 0) {
            return false;
        }

        const todayWindow =
            getScheduleWindowForDay(set, now);

        if (
            todayWindow &&
            now >= todayWindow.start &&
            now < todayWindow.end
        ) {
            return true;
        }

        /*
         * A schedule may start on the previous day and cross midnight.
         */
        const yesterday = new Date(now);
        yesterday.setDate(yesterday.getDate() - 1);

        const yesterdayWindow =
            getScheduleWindowForDay(set, yesterday);

        return Boolean(
            yesterdayWindow &&
            now >= yesterdayWindow.start &&
            now < yesterdayWindow.end
        );
    }

    async function runCycle() {
        if (!context || cycleInProgress) {
            return;
        }

        cycleInProgress = true;

        try {
            /*
             * Always check/read all controller relay states before applying
             * schedule decisions. This makes duration/start-time changes
             * take effect immediately and recovers from Pico resets or
             * power failures.
             */
            if (!context.config.picoAvailable) {
                await context.checkPicoAvailability();
            }

            await context.readAllRelayStates();

            const now = new Date();

            for (const application of context.config.applications) {
                for (const set of application.sets) {
                    const targetState =
                        shouldSetBeOn(set, now);

                    for (const relayNumber of set.relayNumbers) {
                        const relay =
                            context.relayMap.get(relayNumber);

                        if (relay.state !== targetState) {
                            await context.writeRelayState(
                                relayNumber,
                                targetState
                            );
                        }
                    }
                }
            }

            context.updateUi();

        } catch (error) {
            context.config.picoAvailable = false;
            context.updateControllerStatus();

            console.warn(
                "Scheduler cycle failed:",
                error
            );

        } finally {
            cycleInProgress = false;
        }
    }

    async function runNow() {
        await runCycle();
    }

    function start() {
        if (!context) {
            throw new Error("Scheduler is not initialized");
        }

        stop();

        /*
         * Run immediately, then continue at the configured interval.
         */
        runNow();

        timerId = window.setInterval(
            runCycle,
            context.config.schedulerIntervalMs
        );
    }

    function stop() {
        if (timerId !== null) {
            window.clearInterval(timerId);
            timerId = null;
        }
    }

    function isRunning() {
        return timerId !== null;
    }

    return {
        initialize,
        saveSettings,
        shouldSetBeOn,
        runNow,
        start,
        stop,
        isRunning,
        getSetKey
    };
})();
