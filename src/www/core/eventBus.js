"use strict";

window.RelayHub = window.RelayHub || {};

RelayHub.eventBus = (() => {
    const target = new EventTarget();

    function publish(name, detail = null) {
        target.dispatchEvent(
            new CustomEvent(name, { detail })
        );
    }

    function subscribe(name, handler) {
        const listener = event => handler(event.detail);
        target.addEventListener(name, listener);

        return () => {
            target.removeEventListener(name, listener);
        };
    }

    return { publish, subscribe };
})();
