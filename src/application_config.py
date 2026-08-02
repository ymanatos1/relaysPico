"""Application, set, relay, and default scheduler definitions.

Weekday numbers use the JavaScript convention:
0 = Sunday, 1 = Monday, ... 6 = Saturday.
"""

APPLICATIONS = [
    {
        "id": "lighting",
        "name": "Lighting",
        "sets": [
            {
                "id": "internal-lighting",
                "name": "Internal Lighting",
                "enabled": True,
                "relayNumbers": [0, 1, 2],
                "scheduler": {
                    "days": [1, 2, 3, 4, 5],
                    "startTime": "08:00",
                    "durationMinutes": 60
                }
            },
            {
                "id": "external-lighting",
                "name": "External Lighting",
                "enabled": True,
                "relayNumbers": [3, 4, 5],
                "scheduler": {
                    "days": [0, 1, 2, 3, 4, 5, 6],
                    "startTime": "19:00",
                    "durationMinutes": 180
                }
            }
        ]
    },
    {
        "id": "climate",
        "name": "Climate",
        "sets": [
            {
                "id": "primary-climate",
                "name": "Primary Climate Controls",
                "enabled": True,
                "relayNumbers": [6, 7, 8],
                "scheduler": {
                    "days": [1, 2, 3, 4, 5],
                    "startTime": "07:30",
                    "durationMinutes": 120
                }
            },
            {
                "id": "secondary-climate",
                "name": "Secondary Climate Controls",
                "enabled": True,
                "relayNumbers": [9, 10, 11],
                "scheduler": {
                    "days": [],
                    "startTime": "12:00",
                    "durationMinutes": 60
                }
            }
        ]
    },
    {
        "id": "pumps",
        "name": "Pumps",
        "sets": [
            {
                "id": "main-pumps",
                "name": "Main Pumps",
                "enabled": True,
                "relayNumbers": [12, 13, 14],
                "scheduler": {
                    "days": [1, 3, 5],
                    "startTime": "06:00",
                    "durationMinutes": 30
                }
            },
            {
                "id": "auxiliary-pumps",
                "name": "Auxiliary Pumps",
                "enabled": True,
                "relayNumbers": [15, 16, 17],
                "scheduler": {
                    "days": [],
                    "startTime": "18:00",
                    "durationMinutes": 30
                }
            }
        ]
    },
    {
        "id": "security",
        "name": "Security",
        "sets": [
            {
                "id": "access-control",
                "name": "Access Control",
                "enabled": True,
                "relayNumbers": [18, 19, 20],
                "scheduler": {
                    "days": [0, 1, 2, 3, 4, 5, 6],
                    "startTime": "20:00",
                    "durationMinutes": 600
                }
            },
            {
                "id": "security-auxiliary",
                "name": "Auxiliary Security",
                "enabled": True,
                "relayNumbers": [21],
                "scheduler": {
                    "days": [],
                    "startTime": "20:00",
                    "durationMinutes": 600
                }
            }
        ]
    }
]

RELAY_TITLES = {
    0: "Main lights",
    1: "Office lights",
    2: "Exterior lights",
    6: "Heating",
    7: "Cooling",
    8: "Ventilation",
    12: "Pump A",
    13: "Pump B",
    14: "Pump C",
    18: "Main alarm",
    19: "Door control",
    20: "Gate control"
}
