# Pico 2 W Relay Controller

A lightweight relay-control platform for the **Raspberry Pi Pico 2 W**, implemented with **MicroPython** and a browser-based HTML5 application.

The Pico hosts both:

- a small REST API for reading and changing relay states;
- the static web application used to control and monitor the relays.

The current implementation supports up to **22 logical relays**, configurable applications and relay sets, browser-side scheduling, local preview without a Pico, and responsive monitoring from desktop, tablet, or mobile browsers.

---

## Features

- Up to **22 configurable relay outputs**
- Wi-Fi connectivity through the Pico 2 W
- Embedded blocking HTTP server
- REST API for relay state operations
- Responsive HTML5 and Bootstrap interface
- No external backend or web server required
- Dynamic Applications → Sets → Relays data model
- Set-level enable/disable control
- Set-level browser scheduler
- Scheduler weekday selection
- Scheduler start time and ON-duration configuration
- Scheduler execution every 30 seconds
- Immediate schedule re-evaluation after configuration changes
- Scheduler Start/Stop controls
- Global **Turn OFF all relays** command
- Complete Controller State overview
- Responsive application cards
- Simulation mode on the Pico
- Local browser preview without Pico hardware
- Hardware abstraction layer for simulated or GPIO-backed relays
- Automatic Pico availability check through the existing API
- Automatic relay-state reconciliation after Pico restart or power loss

---

## Architecture

```text
Browser
├── Dynamic Bootstrap UI
├── Application / Set / Relay configuration
├── Browser-side scheduler
├── Local preview state
├── Scheduler settings in localStorage
└── REST client
        │
        │ HTTP / JSON
        ▼
Raspberry Pi Pico 2 W
├── MicroPython HTTP server
├── Static file server
├── REST API
├── Relay driver abstraction
└── GPIO outputs
        │
        ▼
Relay driver electronics / relay modules
```

The browser performs the presentation and scheduling work. The Pico remains responsible for:

- serving the static files;
- exposing the relay API;
- storing the current logical relay states;
- driving the GPIO outputs.

This division keeps the Pico implementation small and reduces SRAM usage.

---

## Project Structure

```text
/
├── boot.py
├── config.py
├── relay_driver.py
├── http_server.py
├── main.py
├── README.md
└── www/
    ├── index.html
    ├── config.js
    ├── scheduler.js
    ├── app.js
    └── styles.css
```

The repository layout can match the Pico filesystem layout directly.

Files such as `.gitignore`, screenshots, documentation, and the Git metadata directory are repository-only files and do not need to be copied to the Pico.

---

# Python Modules

## `boot.py`

Executed automatically by MicroPython before `main.py`.

### Responsibilities

- performs minimal startup preparation;
- invokes garbage collection;
- leaves hardware and application startup to `main.py`.

---

## `config.py`

Contains the Pico-side configuration.

### Responsibilities

- Wi-Fi SSID and password;
- Wi-Fi connection timeout;
- HTTP server host and port;
- client timeout;
- maximum request-body size;
- static-content root;
- maximum supported relay count;
- active relay count;
- simulation mode;
- active-low or active-high relay logic;
- GPIO mapping;
- startup validation.

Current relay configuration:

```python
MAX_RELAYS = 22
TOTAL_RELAYS = 22

SIMULATION_MODE = True
ACTIVE_LOW = True

RELAY_GPIO_PINS = list(range(22))
```

`list(range(22))` means GPIO numbers `0` through `21`.

### `MAX_RELAYS` versus `TOTAL_RELAYS`

- `MAX_RELAYS` is the project or hardware upper limit.
- `TOTAL_RELAYS` is the number of relays used by the current installation.

For example:

```python
MAX_RELAYS = 22
TOTAL_RELAYS = 12
```

would configure relays `0` through `11`, while retaining an upper limit of 22.

---

## `relay_driver.py`

Implements the relay hardware abstraction layer.

The HTTP server and API do not access GPIO pins directly. They use a relay-driver interface.

### `SimulatedRelayDriver`

Stores relay states in memory and prints changes to the MicroPython console.

Useful for:

- API development;
- web UI development;
- debugging;
- demonstrations;
- testing before relay hardware is connected.

### `GpioRelayDriver`

Controls physical GPIO outputs.

### Responsibilities

- initializes configured GPIO pins;
- converts logical ON/OFF values to the required GPIO level;
- supports active-low and active-high relay boards;
- stores the current logical state;
- validates relay numbers and boolean state values;
- initializes all configured relays to OFF.

Switching between simulated and physical hardware requires changing:

```python
SIMULATION_MODE = False
```

in `config.py`.

---

## `http_server.py`

Implements a lightweight blocking HTTP server suitable for MicroPython.

### Responsibilities

- accepts TCP client connections;
- processes one request at a time;
- parses HTTP request lines and headers;
- reads and validates request bodies;
- routes REST API calls;
- serves static files from `/www`;
- sends files in small chunks;
- serializes JSON responses;
- returns HTTP errors;
- closes each connection after the response;
- performs periodic garbage collection.

The server intentionally remains synchronous and simple. Multiple browser requests can wait in the socket backlog and are served sequentially.

---

## `main.py`

Application entry point.

### Responsibilities

1. Collect garbage.
2. Create the configured relay driver.
3. Initialize all relays to OFF.
4. Connect to Wi-Fi.
5. Print the assigned IP address.
6. Create the HTTP server.
7. Start the server loop.

Typical console output:

```text
Wi-Fi connected
IP address: 192.168.1.50
Open in browser:
http://192.168.1.50/
```

---

# Web Application

The complete web application is served directly from the Pico.

The same files can also be opened locally for UI development without a Pico.

---

## `www/index.html`

Defines the static page shell.

### Responsibilities

- loads Bootstrap from CDN;
- loads the local stylesheet;
- creates the navigation bar;
- displays controller connection status;
- provides scheduler Start/Stop controls;
- provides the **Turn OFF all relays** button;
- provides the application-tab container;
- loads the JavaScript files in the required order:

```html
<script src="./config.js"></script>
<script src="./scheduler.js"></script>
<script src="./app.js"></script>
```

When opened directly with `file://`, relative paths allow the page to load correctly from the local filesystem.

---

## `www/config.js`

Contains the frontend data model and initial configuration.

### Defines

- `MAX_RELAYS`;
- `TOTAL_RELAYS`;
- `PICO_AVAILABLE`;
- relay metadata;
- relay titles;
- applications;
- sets;
- set enable flags;
- relay assignments;
- initial scheduler values;
- polling interval;
- scheduler interval;
- localStorage key;
- API timeout.

Example set:

```javascript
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
}
```

JavaScript weekday numbers are used:

```text
0 = Sunday
1 = Monday
2 = Tuesday
3 = Wednesday
4 = Thursday
5 = Friday
6 = Saturday
```

An empty `days` array means that the set has no active schedule.

The complete UI organization can be changed by editing `config.js` without changing the rendering logic.

---

## `www/scheduler.js`

Contains the browser-side scheduler implementation.

### Responsibilities

- loads saved scheduler settings from `localStorage`;
- saves changed scheduler settings;
- calculates the active schedule window;
- supports schedules that cross midnight;
- determines whether each set should currently be ON or OFF;
- reads all relay states before applying schedule decisions;
- changes only relays whose state differs from the required state;
- runs an immediate cycle when started;
- repeats according to `schedulerIntervalMs`;
- exposes Start, Stop, Run Now, and running-state operations.

### Scheduler behavior

The scheduler is initially running.

By default it checks every:

```javascript
schedulerIntervalMs: 30000
```

which is 30 seconds.

Each scheduler cycle:

1. checks whether the Pico is available;
2. reads the complete relay state;
3. calculates the required state of every configured set;
4. compares every relay with the required set state;
5. turns relays ON or OFF where correction is needed.

This means the scheduler can restore the intended state after:

- Pico restart;
- Pico power loss;
- lost relay state;
- manual state changes;
- changed start time;
- changed ON duration;
- changed weekdays;
- changed set Enabled flag.

Changing scheduler settings triggers an immediate full scheduler check instead of waiting for the next 30-second interval.

### Scheduler Start/Stop

The UI provides two scheduler-control buttons:

- **Scheduler running / Start scheduler**
- **Stop scheduler / Scheduler stopped**

Stopping the scheduler:

- stops automatic schedule cycles;
- does not disable manual relay controls;
- does not disable the global OFF button;
- leaves current relay states unchanged.

Starting it again performs an immediate scheduler cycle and then resumes periodic checks.

### Browser dependency

The scheduler runs in the browser, not in the Pico.

Therefore, scheduled automation requires at least one browser page to remain open and active.

If several browsers are open, each browser runs its own scheduler. They use the same deterministic set configuration only when their saved settings are identical. For a future centralized installation, scheduler execution could be moved to the Pico or another always-on controller.

---

## `www/app.js`

Contains the main frontend application logic.

### Responsibilities

- validates the frontend configuration;
- creates application tabs dynamically;
- creates set panels dynamically;
- renders relay switches;
- renders scheduler inputs;
- renders scheduler status badges;
- renders Complete Controller State cards;
- groups relay indicators by application and set;
- communicates with the REST API;
- detects Pico availability at startup;
- polls the Pico while it is available;
- manages local preview mode;
- updates relay state across the complete UI;
- handles manual relay changes;
- handles scheduler configuration changes;
- handles scheduler Start/Stop controls;
- implements the global OFF command;
- displays success, warning, and error messages.

---

## `www/styles.css`

Contains the project-specific styling.

### Responsibilities

- Bootstrap customization;
- application-tab styling;
- relay set cards;
- scheduler layout;
- weekday controls;
- relay status colors;
- scheduler-control spacing;
- responsive layout;
- Complete Controller State application cards;
- one row per set inside each application card;
- responsive application-card grid;
- horizontal relay indicators within each set.

---

# Application Data Model

```text
Application
└── Set
    ├── Enabled
    ├── Scheduler
    │   ├── Days
    │   ├── Start time
    │   └── ON duration
    └── Relays
```

Rules:

- each Application contains one or more Sets;
- each Set belongs to one Application;
- each Set contains one or more Relays;
- each Relay belongs to exactly one Set;
- each Set has an `enabled` flag;
- each Set has one scheduler configuration;
- relay numbers must be within `0` to `TOTAL_RELAYS - 1`;
- duplicate relay assignment is rejected by frontend validation.

Example:

```text
Lighting
├── Internal Lighting
│   ├── Enabled: true
│   ├── Schedule: Monday-Friday, 08:00, 60 minutes
│   └── Relays: 0, 1, 2
└── External Lighting
    ├── Enabled: true
    ├── Schedule: Every day, 19:00, 180 minutes
    └── Relays: 3, 4, 5
```

---

# User Interface

## Application Tabs

Each configured application appears as a Bootstrap tab.

Each tab contains:

- its configured relay sets;
- manual relay switches;
- set Enabled control;
- weekday checkboxes;
- start-time input;
- ON-duration input;
- scheduler status;
- Complete Controller State.

---

## Set Enabled Flag

Every set has an Enabled switch.

When a set is disabled:

- its manual relay checkboxes are disabled;
- its scheduler requires the set to be OFF;
- the scheduler status shows `Disabled`.

Disabling a set triggers an immediate scheduler cycle.

---

## Complete Controller State

The Complete Controller State section displays all relay states, not only those belonging to the active tab.

Layout:

- one responsive visual card per application;
- cards appear next to each other where screen width permits;
- cards wrap automatically on smaller screens;
- each set begins on a new line within its application card;
- relay indicators for the same set remain on one horizontal line where possible;
- ON relays use green state styling;
- OFF relays use neutral state styling.

---

## Turn OFF All Relays

The **Turn OFF all relays** button:

1. checks Pico availability;
2. reads all relay states;
3. sends OFF only to relays currently ON;
4. updates the complete UI.

In local preview mode, it changes the browser-local states.

The scheduler may turn scheduled relays back ON during its next cycle. Stop the scheduler first when an emergency OFF state must remain unchanged.

---

# Pico Availability and Local Preview

## Startup availability check

When the page is served over HTTP, `app.js` checks Pico availability using the existing endpoint:

```http
GET /api/relays
```

A separate status endpoint is not required.

The Pico is considered available only when:

- the request succeeds;
- the response is valid JSON;
- the `states` array has exactly `TOTAL_RELAYS` entries.

---

## Local preview mode

When `index.html` is opened directly from disk using `file://`:

- Pico API calls are skipped;
- the UI renders immediately;
- relay changes remain in browser memory;
- scheduler changes can be tested;
- scheduler settings are saved in browser `localStorage`;
- no Python server is required.

The status indicator displays:

```text
Local preview
```

This mode is intended for frontend development and demonstration.

---

## Pico simulation mode

Pico simulation mode is different from browser local preview.

With:

```python
SIMULATION_MODE = True
```

the Pico HTTP server and REST API still run, but relay changes are stored in MicroPython memory instead of being sent to GPIO pins.

### Comparison

| Mode | Pico required | HTTP API | GPIO used | Scheduler |
|---|---:|---:|---:|---:|
| Browser local preview | No | No | No | Browser |
| Pico simulation mode | Yes | Yes | No | Browser |
| Physical relay mode | Yes | Yes | Yes | Browser |

---

# REST API

The controller exposes a compact REST API.

All successful and error responses use JSON, except for static files.

---

## Get all relay states

```http
GET /api/relays
```

Response:

```json
{
    "total": 22,
    "states": [
        false,
        true,
        false
    ]
}
```

Array position equals relay number:

```text
states[0]  = Relay 0
states[1]  = Relay 1
...
states[21] = Relay 21
```

This endpoint is also used for:

- initial Pico availability detection;
- periodic browser polling;
- scheduler state reconciliation;
- recovery after Pico restart or power failure.

---

## Get one relay state

```http
GET /api/relays/{relayNumber}
```

Example:

```http
GET /api/relays/5
```

Response:

```json
{
    "number": 5,
    "state": true
}
```

---

## Change one relay state

```http
PUT /api/relays/{relayNumber}
Content-Type: application/json
```

Request:

```json
{
    "state": true
}
```

Response:

```json
{
    "number": 5,
    "state": true
}
```

The `state` property must be a JSON boolean, not a string or number.

Valid:

```json
{ "state": true }
```

Invalid:

```json
{ "state": "true" }
```

```json
{ "state": 1 }
```

---

## Error response

Example:

```json
{
    "error": "Relay number must be between 0 and 21"
}
```

Possible HTTP status codes include:

| Status | Meaning |
|---:|---|
| `200` | Request completed successfully |
| `400` | Invalid request, relay number, JSON, or state |
| `404` | Resource or static file not found |
| `405` | HTTP method not allowed |
| `413` | Request body exceeds the configured limit |
| `500` | Unexpected server error |

---

# Static File Routes

The Pico also serves the frontend files:

```http
GET /
GET /index.html
GET /config.js
GET /scheduler.js
GET /app.js
GET /styles.css
```

`GET /` resolves to `/www/index.html`.

Static files are streamed in small chunks instead of being loaded completely into SRAM.

---

# First Run

## 1. Install MicroPython

Install the appropriate stable MicroPython UF2 firmware for Raspberry Pi Pico 2 W.

## 2. Copy the project

Copy to the Pico filesystem:

```text
boot.py
config.py
relay_driver.py
http_server.py
main.py
www/
```

The `www` folder must contain:

```text
index.html
config.js
scheduler.js
app.js
styles.css
```

## 3. Configure Wi-Fi

Edit:

```python
WIFI_SSID = "YOUR_WIFI_NAME"
WIFI_PASSWORD = "YOUR_WIFI_PASSWORD"
```

## 4. Start in simulation mode

Keep:

```python
SIMULATION_MODE = True
```

for the first test.

## 5. Reset the Pico

After reset, note the IP address printed in the MicroPython console.

## 6. Open the web page

Example:

```text
http://192.168.1.50/
```

Any browser on the same local network can open the page.

---

# Local Frontend Testing Without Pico

Open:

```text
www/index.html
```

directly in a browser.

Because local static references use `./`, the page can load:

```text
./styles.css
./config.js
./scheduler.js
./app.js
```

The application automatically recognizes the `file:` protocol and enters local preview mode.

No Python, Node.js, simulator API, or local web server is required.

---

# GPIO and Electrical Notes

The Pico GPIO pins must **never drive relay coils directly**.

Use an appropriate interface such as:

- relay module with integrated driver;
- transistor driver stage;
- MOSFET driver stage;
- opto-isolated relay board.

Inductive loads require proper flyback protection.

The GPIO signal level is 3.3 V. Confirm that the selected relay module accepts 3.3 V logic.

The relay power supply must be sized for the number of relays that can be energized simultaneously. Do not attempt to power a large relay bank directly from the Pico's GPIO pins.

---

# Memory and Storage Footprint

The Pico 2 W provides approximately:

- **520 KB SRAM**
- **4 MB flash**

The project uses these resources differently.

## Flash storage

Flash stores:

- the MicroPython firmware;
- Python source or compiled representation;
- HTML;
- CSS;
- JavaScript;
- configuration files.

Repository-only content such as:

- `.git`;
- screenshots;
- documentation;
- GitHub metadata;
- `.gitignore`;
- license files

does not need to be copied to the Pico.

## SRAM

SRAM is used by:

- MicroPython runtime;
- Wi-Fi and TCP/IP stack;
- imported Python modules;
- server and relay objects;
- request and response buffers;
- parsed JSON;
- socket structures.

The browser application does **not** execute in Pico SRAM.

The following run in the client browser:

- Bootstrap rendering;
- DOM elements;
- `app.js`;
- `scheduler.js`;
- application and set objects;
- scheduler timers;
- scheduler calculations;
- `localStorage`.

## Memory-conscious design choices

The implementation reduces SRAM pressure by:

- using a blocking single-request server;
- closing each connection after the response;
- limiting request bodies;
- using small static-file chunks;
- avoiding Flask, FastAPI, Node.js, and databases;
- avoiding WebSockets;
- avoiding TLS on the Pico;
- storing only 22 boolean relay states;
- running scheduler logic in the browser;
- performing periodic garbage collection.

## Runtime measurement

Actual free MicroPython heap depends on the exact firmware build.

It can be measured with:

```python
import gc

gc.collect()

print("Allocated:", gc.mem_alloc())
print("Free:", gc.mem_free())
```

For meaningful testing, measure:

- after startup;
- after Wi-Fi connection;
- before the server loop;
- after loading the page;
- after repeated API calls;
- after long-duration multi-browser testing.

---

# Multi-Browser Behavior

The server processes one request at a time.

For several browsers:

- requests wait in the TCP backlog;
- each request is processed and closed sequentially;
- users may wait briefly under simultaneous load;
- the implementation does not create one Python handler per browser.

The project is intended for a small local installation, approximately one to eight active browser clients, where low complexity is preferred over parallel request handling.

Each browser has its own:

- local scheduler timer;
- localStorage scheduler configuration;
- local preview state.

For consistent scheduling across browsers, configure only one browser as the scheduler host or ensure that all browsers use identical saved settings.

---

# Security Considerations

The current version is designed for a trusted local network.

It currently provides:

- HTTP only;
- no authentication;
- no authorization;
- no TLS;
- no user accounts;
- no audit trail.

Anyone who can reach the Pico's IP address can potentially control the relays.

Do not expose the Pico HTTP server directly to the public Internet.

For deployment beyond a trusted isolated LAN, add an authenticated gateway, reverse proxy, VPN, or another security boundary.

---

# Current Limitations

- Scheduler runs only while a browser page is open.
- Scheduler settings are stored per browser in `localStorage`.
- Different browsers may have different scheduler settings.
- Relay states are not persisted across Pico reboot.
- No authentication or permissions.
- No HTTPS.
- No MQTT.
- No WebSocket push.
- No event history or audit trail.
- No physical confirmation that a relay actually moved.
- `state` represents the commanded GPIO output state.
- Bootstrap styling requires Internet access because it is loaded from CDN.
- The GPIO mapping must be reviewed against the final hardware design.

---

# Possible Future Enhancements

## Planned or high-value candidates

- persistent scheduler configuration on the Pico;
- centralized scheduler execution;
- Pico real-time clock or NTP synchronization;
- authentication;
- role-based permissions;
- event logging;
- audit trail;
- MQTT integration;
- Home Assistant integration;
- configuration import/export;
- local Bootstrap or custom offline CSS;
- OTA firmware update.

## Additional possibilities

- WebSocket state updates;
- relay groups and scenes;
- countdown timers;
- manual override expiration;
- digital inputs;
- analog inputs;
- current or voltage feedback;
- physical relay-state verification;
- temperature and humidity sensors;
- I²C or SPI relay expansion;
- multiple Pico controllers;
- Modbus integration;
- watchdog and health monitoring.

---

# Typical Application Workflow

1. Pico receives power.
2. MicroPython executes `boot.py`.
3. MicroPython executes `main.py`.
4. Configuration is validated.
5. Relay driver is created.
6. Relays are initialized OFF.
7. Pico connects to Wi-Fi.
8. HTTP server starts.
9. Browser requests the application.
10. Pico streams the static files.
11. Browser checks `GET /api/relays`.
12. Browser renders the applications, sets, controls, and state cards.
13. Browser starts polling.
14. Browser scheduler starts by default.
15. Scheduler reads every relay state.
16. Scheduler calculates the target state of every enabled set.
17. Scheduler corrects mismatched relays through `PUT` requests.
18. Manual actions remain available through the UI.

---

# Git Repository Preparation

A practical repository root is:

```text
relaysPico/
├── www/
├── boot.py
├── config.py
├── http_server.py
├── main.py
├── relay_driver.py
├── README.md
├── config.example.py
└── .gitignore
```

Do not commit real Wi-Fi credentials.

Recommended approach:

1. Copy `config.py` to `config.example.py`.
2. Replace credentials in `config.example.py` with placeholders.
3. Add `config.py` to `.gitignore`.

Example `.gitignore`:

```gitignore
config.py

__pycache__/
*.pyc
*.pyo

.vscode/
.idea/

Thumbs.db
Desktop.ini
.DS_Store
```

---

# License

Choose and add an explicit license before describing the project as freely reusable.

Common options include:

- MIT License;
- Apache License 2.0;
- GPLv3;
- proprietary / all rights reserved.

Until a `LICENSE` file is added, normal copyright rules apply.
