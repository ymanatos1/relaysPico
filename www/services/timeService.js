"use strict";

window.RelayHub = window.RelayHub || {};

RelayHub.timeService = (() => {
    function browserTimezone() {
        return Intl.DateTimeFormat()
            .resolvedOptions()
            .timeZone || "Browser local time";
    }

    function browserOffsetMinutes(date = new Date()) {
        return -date.getTimezoneOffset();
    }

    function formatOffset(minutes) {
        const sign = minutes >= 0 ? "+" : "−";
        const absolute = Math.abs(minutes);
        const hours = Math.floor(absolute / 60);
        const remainder = absolute % 60;

        return `${sign}${hours}` +
            (remainder
                ? `:${String(remainder).padStart(2, "0")}`
                : "") +
            " hours";
    }

    function controllerTimezoneName(config) {
        return (
            config.scheduler.timezone?.name ||
            config.scheduler.timezoneName ||
            "Controller local time"
        );
    }

    function createNotice(config, mode) {
        const browserZone = browserTimezone();

        if (mode === RelayHub.ControllerMode.PREVIEW) {
            return {
                className: "time-notice preview",
                text:
                    `Preview mode — schedules use browser local time: ` +
                    `${browserZone}.`
            };
        }

        const controllerZone =
            controllerTimezoneName(config);

        const controllerOffset =
            Number.isInteger(
                config.scheduler.currentUtcOffsetMinutes
            )
                ? config.scheduler.currentUtcOffsetMinutes
                : config.scheduler.utcOffsetMinutes;

        const difference =
            Number.isInteger(controllerOffset)
                ? browserOffsetMinutes() - controllerOffset
                : null;

        if (mode === RelayHub.ControllerMode.FAILOVER) {
            return {
                className: "time-notice failover",
                text:
                    `Failover mode — using cached Pico timezone ` +
                    `${controllerZone}` +
                    (
                        difference === null
                            ? "."
                            : `; browser difference: ` +
                              `${formatOffset(difference)}.`
                    )
            };
        }

        return {
            className: "time-notice connected",
            text:
                `Connected — scheduler times use Pico timezone ` +
                `${controllerZone}` +
                (
                    difference === null
                        ? `; browser timezone: ${browserZone}.`
                        : difference === 0
                            ? `; browser timezone currently has the same offset.`
                            : `; browser timezone ${browserZone} differs by ` +
                              `${formatOffset(difference)}.`
                )
        };
    }

    return {
        browserTimezone,
        browserOffsetMinutes,
        createNotice
    };
})();
