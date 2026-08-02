"use strict";

const MAX_RELAYS = 22;
const TOTAL_RELAYS = 22;

let PICO_AVAILABLE = false;

if (TOTAL_RELAYS < 1 || TOTAL_RELAYS > MAX_RELAYS) {
    throw new Error(
        "TOTAL_RELAYS must be between 1 and MAX_RELAYS"
    );
}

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
 * Every set explicitly defines its initial scheduler configuration.
 *
 * days use JavaScript weekday numbers:
 * 0 = Sunday, 1 = Monday, ... 6 = Saturday.
 *
 * An empty days array means that the set has no active schedule.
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
    connectionTimeoutMs: 1500,

    schedulerIntervalMs: 30000,
    schedulerStorageKey: "pico-relay-controller-scheduler-v2",

    relays,
    applications,

    get picoAvailable() {
        return PICO_AVAILABLE;
    },

    set picoAvailable(value) {
        PICO_AVAILABLE = Boolean(value);
    }
};
