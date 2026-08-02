"use strict";

window.RelayHub = window.RelayHub || {};

RelayHub.logService = (() => {
    const entries = [];

    function getMaximumEntries() {
        const configured =
            window.RELAY_UI_CONFIG?.maxLogEntries;

        if (
            Number.isInteger(configured) &&
            configured >= 1
        ) {
            return configured;
        }

        return 500;
    }

    function add(level, source, message, details = null) {
        const entry = {
            id: Date.now() + Math.random(),
            timestamp: new Date(),
            level,
            source,
            message,
            details
        };

        entries.push(entry);

        const maximumEntries =
            getMaximumEntries();

        while (entries.length > maximumEntries) {
            entries.shift();
        }

        RelayHub.eventBus.publish(
            "logEntryAdded",
            entry
        );

        return entry;
    }

    function verbose(source, message, details = null) {
        return add(
            RelayHub.LogLevel.VERBOSE,
            source,
            message,
            details
        );
    }

    function warning(source, message, details = null) {
        return add(
            RelayHub.LogLevel.WARNING,
            source,
            message,
            details
        );
    }

    function error(source, message, details = null) {
        return add(
            RelayHub.LogLevel.ERROR,
            source,
            message,
            details
        );
    }

    function clear() {
        entries.length = 0;
        RelayHub.eventBus.publish("logCleared");
    }

    function getEntries() {
        return [...entries];
    }

    function getMaximumEntryCount() {
        return getMaximumEntries();
    }

    return {
        verbose,
        warning,
        error,
        clear,
        getEntries,
        getMaximumEntryCount
    };
})();
