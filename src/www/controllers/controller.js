"use strict";

window.RelayHub = window.RelayHub || {};

RelayHub.Controller = class {
    constructor(mode) {
        this.mode = mode;
    }

    getMode() {
        return this.mode;
    }
};
