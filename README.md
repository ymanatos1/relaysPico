# RelayHub

**Status:** 🟡 Under Testing

RelayHub is a lightweight embedded relay-control and scheduling platform for the Raspberry Pi Pico 2 W. It combines MicroPython firmware, a browser-based management interface, a REST API, persistent scheduling, controller-timezone handling, local preview support and browser failover.

The Pico remains the authoritative controller whenever it is available. The browser provides configuration, visualization, diagnostics and a temporary fallback scheduler when the Pico cannot be reached.

## Contents

- [Project Overview](#project-overview)
- [Main Features](#main-features)
- [Hardware Requirements](#hardware-requirements)
- [Repository Structure](#repository-structure)
- [System Architecture](#system-architecture)
- [Application Data Model](#application-data-model)
- [Relay Management](#relay-management)
- [Scheduler Overview](#scheduler-overview)
- [Controller Modes](#controller-modes)
- [Time and Timezones](#time-and-timezones)
- [Synchronization and Multi-User Behaviour](#synchronization-and-multi-user-behaviour)
- [REST API Overview](#rest-api-overview)
- [Configuration and Persistence](#configuration-and-persistence)
- [Browser User Interface](#browser-user-interface)
- [System Log](#system-log)
- [Simulation and Preview](#simulation-and-preview)
- [Memory and Performance](#memory-and-performance)
- [First Run](#first-run)
- [Electrical Safety](#electrical-safety)
- [Current Limitations](#current-limitations)
- [Roadmap](#roadmap)
- [Architecture Comparison with a Reference Irrigation Controller](#architecture-comparison-with-a-reference-irrigation-controller)
- [Detailed Documentation](#detailed-documentation)

## Project Overview

RelayHub began as a simple Pico-controlled relay board and evolved into a small embedded automation platform.

The current system supports:

- a configurable number of logical relays, currently designed around a maximum of 22 Pico GPIO-controlled outputs;
- logical Applications containing one or more Sets;
- Sets containing one or more Relays;
- one schedule per Set;
- autonomous scheduling on the Pico;
- temporary browser-side scheduling when the Pico is unavailable;
- multiple browser clients that monitor the same controller state;
- browser-only preview and development without Pico hardware;
- simulated Pico relay operation without relay hardware;
- persistent scheduler configuration;
- a responsive Bootstrap-based interface;
- structured browser logging.

The implementation deliberately favours simplicity and low memory use. The Pico HTTP server is intentionally lightweight and processes one request at a time. Browser functionality is allowed to be richer because it uses the client device's memory rather than Pico RAM.

## Main Features

### Relay control

- Read all relay states.
- Read one relay state.
- Switch one relay on or off.
- Turn all relays off.
- Support ACTIVE_LOW relay boards.
- Support simulated relay drivers.
- Keep relay access behind a hardware-abstraction layer.

### Configurable organisation

RelayHub uses this hierarchy:

```text
Application
└── Set
    └── Relay
```

An Application is a user-facing grouping such as Lighting, Irrigation or Climate.

A Set groups relays that:

- belong to the same logical function;
- share one enable flag;
- share one schedule;
- are switched together by the scheduler.

Each relay belongs to exactly one Set, and each Set belongs to exactly one Application.

### Scheduling

Each Set can define:

- whether the Set is enabled;
- the active weekdays;
- the local controller start time;
- the ON duration in minutes;
- the relay numbers controlled by that Set.

The Pico scheduler executes autonomously, even when no browser is open.

### Browser failover

The browser also contains a scheduler. It is not authoritative while the Pico is connected. It is used only:

- in Preview mode;
- in Failover mode when the Pico is unavailable.

When the Pico reconnects, browser scheduling stops and the Pico configuration becomes authoritative again.

### Multiple browser clients

Every browser periodically reads:

- relay states;
- scheduler state;
- scheduler configuration;
- controller availability;
- controller time information.

This allows one user to see changes made by another user.

### Logging

The browser System Log records:

- Pico availability checks;
- REST calls;
- relay reads and writes;
- scheduler operations;
- failover transitions;
- cache use;
- set enable/disable events;
- browser-side scheduling.

Messages are displayed newest first.

## Hardware Requirements

Required:

- Raspberry Pi Pico 2 W;
- suitable relay board or external driver stage;
- stable power source for the Pico;
- appropriate relay-coil power source;
- Wi-Fi network for browser access.

Optional:

- DS3231 or another battery-backed RTC;
- opto-isolated relay board;
- I²C or SPI expansion hardware;
- external sensors.

## Repository Structure

A typical current structure is:

```text
/
├── boot.py
├── config.py
├── application_config.py
├── relay_driver.py
├── relay_controller.py
├── scheduler.py
├── scheduler_store.py
├── time_service.py
├── http_server.py
├── api.py
├── main.py
├── scheduler_config.json          # created at runtime
├── www/
│   ├── index.html
│   ├── config.js
│   ├── scheduler.js
│   ├── app.js
│   ├── styles.css
│   ├── core/
│   ├── controllers/
│   ├── services/
│   └── ui/
├── docs/
│   ├── Browser-And-Pico-Architecture.md
│   ├── Scheduler.md
│   ├── Time-And-Timezones.md
│   └── REST-API.md
└── README.md
```

The exact filenames may evolve, but the responsibilities remain separated between:

- relay hardware control;
- scheduling;
- time handling;
- persistence;
- HTTP and API processing;
- browser configuration;
- browser services;
- browser rendering.

## System Architecture

RelayHub has two cooperating runtimes.

### Pico runtime

The Pico is responsible for:

- GPIO initialization;
- relay state changes;
- autonomous scheduling;
- persistent scheduler configuration;
- UTC time and controller-local time calculation;
- REST API responses;
- static web-file hosting;
- safe startup behaviour.

### Browser runtime

The browser is responsible for:

- rendering Applications, Sets and Relays;
- reading and editing scheduler configuration;
- displaying relay states;
- polling for changes;
- showing controller mode;
- showing timezone differences;
- caching the latest Pico configuration;
- local preview;
- failover scheduling;
- diagnostics and logging.

### Authority rule

The Pico is authoritative whenever it is reachable.

Therefore:

- relay states read from the Pico replace browser-local values;
- scheduler values read from the Pico replace browser-local values;
- browser fallback stops on reconnection;
- the browser never silently changes the controller timezone based on the browser user's location.

For full architectural detail, see [Browser and Pico Architecture](docs/Browser-And-Pico-Architecture.md).

## Application Data Model

### Application

An Application has:

- an identifier;
- a display name;
- one or more Sets.

The browser creates one tab per Application.

### Set

A Set has:

- an identifier;
- a display name;
- an enable flag;
- relay numbers;
- scheduler configuration.

When a Set is disabled:

- the Set remains visible;
- only its title and Enabled checkbox remain visible in its main panel;
- its body is collapsed;
- its representation in Complete Controller State remains visible but is visually disabled;
- the scheduler treats the Set as OFF.

### Relay

A Relay has:

- a logical number;
- a display title;
- a runtime state;
- one mapped GPIO pin.

Relay numbering is independent of the descriptive title. A typical configuration maps Relay 0 to GPIO 0, Relay 1 to GPIO 1 and so on, but the mapping is configurable.

## Relay Management

### MAX_RELAYS and TOTAL_RELAYS

`MAX_RELAYS` defines the maximum number the implementation permits.

`TOTAL_RELAYS` defines how many are actually configured.

Therefore:

```text
TOTAL_RELAYS <= MAX_RELAYS
```

A typical current configuration is:

```python
MAX_RELAYS = 22
TOTAL_RELAYS = 22
RELAY_GPIO_PINS = list(range(22))
```

This maps logical relays 0 through 21 to GPIO pins 0 through 21.

### ACTIVE_LOW

Many relay boards are active-low. In that arrangement:

- writing GPIO LOW energizes the relay;
- writing GPIO HIGH releases the relay.

`ACTIVE_LOW` allows the logical RelayHub state to remain intuitive:

```text
True  = relay ON
False = relay OFF
```

while the driver translates that logical state into the correct electrical pin level.

### Safe startup

The hardware driver should initialize every configured relay into the logical OFF state before normal operation begins.

### Simulation driver

The simulated driver stores relay state in memory instead of touching GPIO. It is useful for:

- API development;
- browser development;
- scheduler testing;
- demonstrations;
- debugging without relay hardware.

## Scheduler Overview

RelayHub uses a hybrid scheduling model.

### Pico scheduler

The Pico scheduler is the normal execution engine.

It:

- runs autonomously;
- evaluates every configured Set;
- switches all relays belonging to a Set;
- persists configuration;
- continues after browsers close;
- corrects relay-state mismatches;
- can be started or stopped globally.

### Browser scheduler

The browser scheduler is a fallback mechanism.

It runs only:

- in pure Preview mode;
- when the Pico is unavailable and browser failover is active.

### Global Start and Stop

When the Pico is connected:

- Start Scheduler updates the Pico scheduler;
- Stop Scheduler disables automatic Pico scheduling;
- current relay states remain unchanged when scheduling is stopped.

When the Pico is unavailable:

- the same buttons control the browser scheduler;
- local scheduler state is stored in browser storage;
- relay state remains unchanged when browser scheduling is stopped.

### Set-level behaviour

A Set is eligible to run only when:

- the global scheduler is enabled;
- the Set itself is enabled;
- the current controller-local weekday is selected;
- the controller-local current time is within the configured interval.

For the full design and algorithm, see [Scheduler](docs/Scheduler.md).

## Controller Modes

### Connected mode

The Pico is reachable.

- Pico scheduler is authoritative.
- Relay reads and writes use the REST API.
- Scheduler changes are persisted on the Pico.
- The browser polls the Pico.
- The timezone notice shows the controller timezone and browser difference.

### Failover mode

The Pico was previously reachable, but is currently unavailable.

- The browser uses the latest cached Pico scheduler configuration.
- The browser scheduler runs while the page remains open.
- Cached controller timezone semantics are preserved.
- The browser periodically checks for Pico reconnection.
- On reconnection, failover stops immediately.

### Preview mode

No usable Pico cache exists and the Pico is unavailable.

- The browser uses configuration defaults.
- Relay state is local to the browser.
- Scheduling uses browser-local time.
- No Python API calls are required.

## Time and Timezones

RelayHub separates four concepts:

1. UTC.
2. Controller timezone.
3. Controller-local time.
4. Browser-local time.

### UTC RTC

The Pico RTC stores UTC.

This avoids:

- storing ambiguous local times;
- coupling the RTC to one timezone offset;
- errors when daylight-saving rules change.

### Controller timezone

The controller timezone represents the physical installation, for example:

```text
Europe/Athens
```

All schedules are interpreted in this timezone.

A stored schedule such as:

```text
Monday at 08:00
```

always means Monday at 08:00 in the controller timezone.

### Browser timezone

The browser may run in any timezone.

Its timezone is used for:

- user information;
- display of the current difference;
- pure Preview mode.

It is not allowed to silently replace the controller timezone during ordinary API calls.

### Status notice

When connected, the browser displays a blue notice containing:

- controller timezone;
- browser timezone;
- current offset difference.

When there is no Pico and no cached Pico configuration, Preview mode uses browser-local time.

For full detail, see [Time and Timezones](docs/Time-And-Timezones.md).

## Synchronization and Multi-User Behaviour

The browser polls at a configurable interval.

A typical value is:

```javascript
pollingIntervalMs: 2500
```

Polling reads relay and scheduler state. It serves several purposes:

- detect manual changes made by another browser;
- detect scheduler changes made by another browser;
- detect Pico restart;
- detect Pico disconnection;
- detect Pico reconnection;
- refresh the cached Pico scheduler configuration.

### Cached configuration precedence

When browser failover is required, the browser uses:

1. the latest valid Pico scheduler configuration cached by that browser;
2. browser-local fallback settings if no Pico cache exists;
3. defaults from `config.js` if neither exists.

Browser-only changes made during fallback do not overwrite the separate cached Pico configuration.

### Reconnection

After the Pico becomes reachable:

- browser fallback scheduling stops;
- Pico scheduler state is read;
- Pico relay state is read;
- Pico configuration becomes authoritative;
- the browser resumes normal polling.

## REST API Overview

The REST API supports relay control, scheduler control and time handling.

Principal endpoints include:

```http
GET  /api/relays
GET  /api/relays/{relayNumber}
PUT  /api/relays/{relayNumber}

GET  /api/scheduler
PUT  /api/scheduler

GET  /api/scheduler/sets/{applicationId}/{setId}
PUT  /api/scheduler/sets/{applicationId}/{setId}

POST /api/scheduler/run

GET  /api/time
PUT  /api/time
```

See [REST API](docs/REST-API.md) for request and response examples.

## Configuration and Persistence

### Pico configuration

`config.py` normally contains:

- Wi-Fi credentials;
- HTTP host and port;
- maximum relay count;
- total relay count;
- GPIO mapping;
- simulation mode;
- active-low setting;
- static controller defaults.

`application_config.py` normally contains:

- Applications;
- Sets;
- relay membership;
- default schedule values.

### Browser configuration

`www/config.js` normally contains:

- Applications and display metadata;
- relay titles;
- polling interval;
- request timeout;
- browser scheduler interval;
- local-storage keys;
- configurable maximum log entries;
- preview defaults.

### Scheduler persistence

Pico scheduler settings are stored in:

```text
/scheduler_config.json
```

The store validates data and falls back to configured defaults if the persisted file is missing or unusable.

### Browser persistence

The browser uses `localStorage` for:

- latest cached Pico scheduler configuration;
- browser-local fallback scheduler configuration;
- log and UI-related values where applicable.

## Browser User Interface

### Header

The header contains:

- RelayHub title;
- controller status;
- scheduler controls;
- Turn OFF All Relays action.

### Timezone notice

The notice communicates the active time interpretation.

- Connected: Pico/controller timezone.
- Failover: cached Pico timezone.
- Preview: browser-local timezone.

### Application tabs

Each Application becomes one tab.

### Set cards

Each Set card contains:

- title;
- Enabled checkbox;
- relay controls;
- weekdays;
- start time;
- ON duration.

Disabled Sets collapse to their header.

### Complete Controller State

This area presents all relay indicators grouped by:

- Application cards;
- Set rows inside each Application.

Disabled Sets remain visible but are visually muted and labelled Disabled.

### Scheduler controls

The UI indicates whether:

- Pico scheduler is running;
- browser scheduler is running;
- scheduler is stopped.

## System Log

The System Log occupies the area from the lowest visible application content down to the browser-window bottom when space is available.

When Set cards expand or collapse, CSS flex layout recalculates the log height automatically.

If the application content is too tall, the log keeps a minimum height and the page becomes scrollable.

### Levels

- Verbose — green.
- Warning — orange.
- Error — red.

### Ordering

Newest entries appear at the top.

### Visible columns

- time;
- source;
- message.

Severity is represented visually rather than by an extra text column.

### Maximum entries

The browser-memory limit is configurable:

```javascript
maxLogEntries: 500
```

When the limit is exceeded, the oldest retained entries are removed.

### Controls

- severity filters;
- Pause/Resume;
- Clear;
- Collapse/Expand.

## Simulation and Preview

### Simulation mode

Simulation mode runs the Pico firmware without physical relay hardware.

Enable it with:

```python
SIMULATION_MODE = True
```

### Preview mode

Preview mode runs the browser without a Pico.

It is intended for:

- UI development;
- local demonstrations;
- configuration work;
- scheduler experiments.

## Memory and Performance

RelayHub places rich UI behaviour in the browser because browser memory does not consume Pico RAM.

Browser-only features include:

- System Log;
- Event Bus;
- filters;
- responsive layout;
- dynamic rendering;
- local cache;
- failover scheduling.

Pico-resident features include:

- relay driver;
- scheduler;
- persistent scheduler store;
- time service;
- HTTP server;
- REST API.

The server processes one request at a time. This reduces:

- simultaneous socket memory;
- response buffering;
- concurrency complexity;
- fragmentation risk.

Additional backend features such as WebSockets, MQTT, authentication sessions and server-side audit buffers should be added only after measuring free MicroPython heap under realistic load.

## First Run

1. Install MicroPython for Raspberry Pi Pico 2 W.
2. Copy the Python files and `www` directory to the Pico.
3. Set `WIFI_SSID` and `WIFI_PASSWORD` in `config.py`.
4. Keep `SIMULATION_MODE = True` initially.
5. Reset the Pico.
6. Read the printed IP address.
7. Open that address in a browser.
8. Test relay and scheduler behaviour.
9. Configure the real relay driver and wiring.
10. Change `SIMULATION_MODE` only after electrical validation.

## Electrical Safety

The Pico GPIO pins must never drive relay coils directly.

Use:

- a relay module with built-in drivers;
- a transistor driver stage;
- a MOSFET driver stage;
- an opto-isolated relay board.

Relay coils require appropriate flyback protection unless it is already provided by the relay module.

The Pico and relay board must use compatible logic levels and a suitable grounding arrangement.

## Current Limitations

- HTTP only.
- No authentication.
- No HTTPS.
- One HTTP request processed at a time.
- Polling rather than push updates.
- No MQTT.
- No WebSockets.
- No central multi-controller dashboard.
- Pico internal RTC is not battery-backed.
- Browser failover works only while the browser page remains open.
- Final hardware behaviour requires validation on the actual relay board.

## Roadmap

Potential future work includes:

- authentication;
- API tokens;
- role-based access;
- import/export;
- configuration backup;
- MQTT;
- WebSockets;
- audit history;
- multiple controllers;
- external RTC integration;
- digital inputs;
- sensor integration;
- I²C or SPI relay expansion.

These are not part of the current tested baseline.

## Architecture Comparison with a Reference Irrigation Controller

During the design of RelayHub, an existing Raspberry Pi Pico irrigation controller was
reviewed in detail to identify architectural strengths, weaknesses, operational risks,
and ideas worth adopting.

The review compares the two projects from multiple perspectives, including:

- overall architecture;
- scheduler design;
- time and timezone handling;
- persistence;
- REST API design;
- browser architecture;
- memory usage;
- unattended operation;
- reliability;
- extensibility;
- long-term maintenance.

The document also contains engineering recommendations that influenced RelayHub's design, including:

- configurable hardware watchdog support;
- formal controller startup sequence;
- periodic NTP re-synchronization;
- controller health monitoring;
- runtime diagnostics;
- optional relay activation sequencing;
- long-duration soak testing.

Conversely, it explains why RelayHub intentionally avoids several design choices found in the reference implementation, such as:

- monolithic architecture;
- fixed timezone offsets;
- GET requests for state-changing operations;
- server-side HTML generation;
- non-persistent configuration;
- exact-minute scheduler triggering.

For the complete engineering review, see:

**📄 [Comparative Architecture Study](docs/Comparative-Architecture-Study.md)**


## Detailed Documentation

- [Browser and Pico Architecture](docs/Browser-And-Pico-Architecture.md)
- [Scheduler](docs/Scheduler.md)
- [Time and Timezones](docs/Time-And-Timezones.md)
- [REST API](docs/REST-API.md)
