"use strict";

const MAX_RELAYS = 22;
const TOTAL_RELAYS = 22;
let PICO_AVAILABLE = false;

const relays = Array.from(
    { length: TOTAL_RELAYS },
    (_, number) => ({
        number,
        title: `Relay ${number}`,
        state: false
    })
);

relays[0].title = "Main lights";
relays[1].title = "Office lights";
relays[2].title = "Exterior lights";
relays[6].title = "Heating";
relays[7].title = "Cooling";
relays[8].title = "Ventilation";
relays[12].title = "Pump A";
relays[13].title = "Pump B";
relays[14].title = "Pump C";
relays[18].title = "Main alarm";
relays[19].title = "Door control";
relays[20].title = "Gate control";

/*
 * These values are local-preview defaults. When a Pico is available,
 * scheduler.js replaces them with GET /api/scheduler results.
 */
const applications = [
    {
        id: "lighting",
        name: "Lighting",
        sets: [
            {
                id: "internal-lighting",
                name: "Internal Lighting",
                enabled: true,
                relayNumbers: [0, 1, 2],
                scheduler: {
                    days: [1, 2, 3, 4, 5],
                    startTime: "08:00",
                    durationMinutes: 60
                }
            },
            {
                id: "external-lighting",
                name: "External Lighting",
                enabled: true,
                relayNumbers: [3, 4, 5],
                scheduler: {
                    days: [0, 1, 2, 3, 4, 5, 6],
                    startTime: "19:00",
                    durationMinutes: 180
                }
            }
        ]
    },
    {
        id: "climate",
        name: "Climate",
        sets: [
            {
                id: "primary-climate",
                name: "Primary Climate Controls",
                enabled: true,
                relayNumbers: [6, 7, 8],
                scheduler: {
                    days: [1, 2, 3, 4, 5],
                    startTime: "07:30",
                    durationMinutes: 120
                }
            },
            {
                id: "secondary-climate",
                name: "Secondary Climate Controls",
                enabled: true,
                relayNumbers: [9, 10, 11],
                scheduler: {
                    days: [],
                    startTime: "12:00",
                    durationMinutes: 60
                }
            }
        ]
    },
    {
        id: "pumps",
        name: "Pumps",
        sets: [
            {
                id: "main-pumps",
                name: "Main Pumps",
                enabled: true,
                relayNumbers: [12, 13, 14],
                scheduler: {
                    days: [1, 3, 5],
                    startTime: "06:00",
                    durationMinutes: 30
                }
            },
            {
                id: "auxiliary-pumps",
                name: "Auxiliary Pumps",
                enabled: true,
                relayNumbers: [15, 16, 17],
                scheduler: {
                    days: [],
                    startTime: "18:00",
                    durationMinutes: 30
                }
            }
        ]
    },
    {
        id: "security",
        name: "Security",
        sets: [
            {
                id: "access-control",
                name: "Access Control",
                enabled: true,
                relayNumbers: [18, 19, 20],
                scheduler: {
                    days: [0, 1, 2, 3, 4, 5, 6],
                    startTime: "20:00",
                    durationMinutes: 600
                }
            },
            {
                id: "security-auxiliary",
                name: "Auxiliary Security",
                enabled: true,
                relayNumbers: [21],
                scheduler: {
                    days: [],
                    startTime: "20:00",
                    durationMinutes: 600
                }
            }
        ]
    }
];

window.RELAY_UI_CONFIG = {
    title: "Pico Relay Controller",
    maxRelays: MAX_RELAYS,
    totalRelays: TOTAL_RELAYS,
    pollingIntervalMs: 2500,
    connectionTimeoutMs: 2000,

    /*
     * Maximum number of browser log entries retained in memory.
     * Newest entries are displayed first.
     */
    maxLogEntries: 500,

    /*
     * Used only while the Pico is unavailable.
     * When the Pico is online, scheduling is performed by Python.
     */
    localSchedulerIntervalMs: 30000,
    localSchedulerStorageKey:
        "pico-relay-controller-local-scheduler-v1",

    /*
     * Last valid scheduler configuration read from the Pico.
     * Used as the preferred browser-failover configuration.
     */
    picoSchedulerCacheStorageKey:
        "pico-relay-controller-pico-scheduler-cache-v1",
    relays,
    applications,
    scheduler: {
        enabled: true,
        intervalSeconds: 30,
        utcOffsetMinutes:
            -new Date().getTimezoneOffset(),
        timeValid: false,
        timeSynchronized: false,
        dateTime: null
    },

    get picoAvailable() {
        return PICO_AVAILABLE;
    },

    set picoAvailable(value) {
        PICO_AVAILABLE = Boolean(value);
    }
};
