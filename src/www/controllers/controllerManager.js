"use strict";

window.RelayHub = window.RelayHub || {};

RelayHub.controllerManager = (() => {
    let mode = RelayHub.ControllerMode.PREVIEW;

    function setMode(nextMode, reason = "") {
        if (mode === nextMode) {
            return;
        }

        const previousMode = mode;
        mode = nextMode;

        RelayHub.logService.verbose(
            "ControllerManager",
            `Mode changed from ${previousMode} to ${nextMode}` +
            (reason ? `: ${reason}` : "")
        );

        RelayHub.eventBus.publish(
            "controllerModeChanged",
            {
                previousMode,
                mode,
                reason
            }
        );
    }

    function getMode() {
        return mode;
    }

    return { setMode, getMode };
})();
