"use strict";

window.RelayHub = window.RelayHub || {};

RelayHub.statusBar = (() => {
    let element = null;
    let config = null;

    function initialize(target, applicationConfig) {
        element = target;
        config = applicationConfig;

        RelayHub.eventBus.subscribe(
            "controllerModeChanged",
            render
        );
    }

    function render() {
        if (!element || !config) {
            return;
        }

        const notice = RelayHub.timeService.createNotice(
            config,
            RelayHub.controllerManager.getMode()
        );

        element.className = notice.className;
        element.textContent = notice.text;
    }

    return { initialize, render };
})();
