"use strict";

window.RelayHub = window.RelayHub || {};

RelayHub.pollingService = (() => {
    let timerId = null;
    let running = false;

    function start(callback, intervalMs) {
        stop();
        running = true;

        async function tick() {
            if (!running) {
                return;
            }

            try {
                await callback();
            } finally {
                if (running) {
                    timerId = window.setTimeout(
                        tick,
                        intervalMs
                    );
                }
            }
        }

        timerId = window.setTimeout(tick, intervalMs);
    }

    function stop() {
        running = false;

        if (timerId !== null) {
            window.clearTimeout(timerId);
            timerId = null;
        }
    }

    return { start, stop };
})();
