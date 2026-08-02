"use strict";

window.RelayHub = window.RelayHub || {};

RelayHub.ControllerMode = Object.freeze({
    CONNECTED: "connected",
    FAILOVER: "failover",
    PREVIEW: "preview"
});

RelayHub.LogLevel = Object.freeze({
    VERBOSE: "verbose",
    WARNING: "warning",
    ERROR: "error"
});
