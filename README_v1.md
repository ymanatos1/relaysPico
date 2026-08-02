# Pico 2 W Relay Controller

## Project structure

- boot.py
- config.py
- relay_driver.py
- http_server.py
- main.py
- www/index.html
- www/config.js
- www/app.js
- www/styles.css

## First run

1. Install MicroPython for Raspberry Pi Pico 2 W.
2. Copy all files and the `www` folder to the Pico.
3. Set `WIFI_SSID` and `WIFI_PASSWORD` in `config.py`.
4. Keep `SIMULATION_MODE = True`.
5. Reset the Pico.
6. Open the printed IP address in a browser.

## Relay configuration

- `MAX_RELAYS = 22`
- `TOTAL_RELAYS = 22`
- `RELAY_GPIO_PINS = list(range(22))` means GPIO 0 through GPIO 21.

Do not drive relay coils directly from Pico GPIO pins. Use a suitable relay module or transistor/MOSFET driver stage.





# Pico 2 W Relay Controller Details

A lightweight relay automation platform built with **MicroPython** for the **Raspberry Pi Pico 2 W**.

The controller exposes a REST HTTP API and hosts a responsive HTML5 web application directly from the Pico, allowing one or more users on the local network to monitor and control relay outputs using any modern web browser.

The project is intentionally designed to be simple, modular and extensible while remaining suitable for the limited resources of the Pico 2 W.

---

# Features

- Supports up to **22 configurable relay outputs**
- Wi-Fi connectivity
- Embedded HTTP server
- REST API
- HTML5 / Bootstrap user interface
- No external backend required
- Configurable Applications, Sets and Relays
- Simulation mode for development without relay hardware
- Hardware abstraction layer
- Responsive UI for desktop, tablet and mobile devices

---

# Project Structure

```text
/
│
├── boot.py
├── config.py
├── relay_driver.py
├── http_server.py
├── main.py
│
└── www/
    ├── index.html
    ├── config.js
    ├── app.js
    └── styles.css
```

---

# Python Modules

## boot.py

Executed automatically by MicroPython before the application starts.

### Responsibilities

- Performs basic startup initialisation
- Prepares the MicroPython runtime
- Can later be extended for hardware initialisation or logging

---

## config.py

Contains the complete controller configuration.

### Responsibilities

- Wi-Fi configuration
- HTTP server configuration
- Relay configuration
- GPIO mapping
- Simulation mode
- Active High / Active Low configuration
- Configuration validation

Example:

```python
MAX_RELAYS = 22
TOTAL_RELAYS = 22

SIMULATION_MODE = True

RELAY_GPIO_PINS = list(range(22))
```

---

## relay_driver.py

Implements the hardware abstraction layer.

The remainder of the application never accesses GPIO pins directly.

Instead, it communicates only through the Relay Driver interface.

### SimulatedRelayDriver

Stores relay states in memory.

Useful for

- API development
- UI development
- unit testing
- debugging
- development without relay hardware

### GpioRelayDriver

Controls the actual GPIO outputs.

Responsibilities

- GPIO initialisation
- Relay ON/OFF control
- Relay state storage
- Safe startup (all relays OFF)

Switching between simulated and physical hardware requires changing only one configuration value.

---

## http_server.py

Implements a lightweight blocking HTTP server suitable for MicroPython.

### Responsibilities

- HTTP request parsing
- Static file hosting
- REST API implementation
- JSON serialisation
- HTTP error handling
- MIME type detection
- Client timeout handling

The server intentionally processes one request at a time in order to minimise RAM usage and implementation complexity.

---

## main.py

Application entry point.

### Responsibilities

- Initialise configuration
- Connect to Wi-Fi
- Create the relay driver
- Start the HTTP server
- Run the application

---

# Web Application

The complete web application is hosted directly on the Pico.

No external web server is required.

---

## index.html

Main application page.

Responsibilities

- Bootstrap layout
- Navigation bar
- Tab container
- Application startup

---

## config.js

Contains the complete UI configuration.

Defines

- Applications
- Sets
- Relay assignments
- Relay titles
- Polling interval

Example:

```text
Lighting

    Internal Lighting
        Relay 0
        Relay 1
        Relay 2

    External Lighting
        Relay 3
        Relay 4
        Relay 5
```

The entire UI organisation can be modified by editing this file only.

No JavaScript code changes are required.

---

## app.js

Contains the application logic.

Responsibilities

- Dynamic tab generation
- Dynamic relay control generation
- REST API communication
- Controller polling
- Relay state synchronisation
- Validation
- Error handling
- Status updates

Almost the entire page is generated dynamically from `config.js`.

---

## styles.css

Contains all application styling.

Responsibilities

- Bootstrap customisation
- Responsive layout
- Relay colours
- Controller state visualisation
- Typography
- Spacing

---

# REST API

The controller exposes a small REST API.

---

## Get all relay states

```http
GET /api/relays
```

Response

```json
{
    "total": 22,
    "states": [
        false,
        true,
        false,
        ...
    ]
}
```

---

## Get one relay

```http
GET /api/relays/{relayNumber}
```

Example

```http
GET /api/relays/5
```

Response

```json
{
    "number": 5,
    "state": true
}
```

---

## Change relay state

```http
PUT /api/relays/{relayNumber}
```

Request

```json
{
    "state": true
}
```

Response

```json
{
    "number": 5,
    "state": true
}
```

---

## Error Response

Example

```json
{
    "error": "Relay number must be between 0 and 21"
}
```

---

# Application Data Model

The UI hierarchy is

```text
Application
    └── Set
            └── Relay
```

Rules

- Each Application contains one or more Sets.
- Each Set contains one or more Relays.
- Every Relay belongs to exactly one Set.
- Every Set belongs to exactly one Application.

Example

```text
Lighting

    Internal Lighting
        Relay 0
        Relay 1
        Relay 2

    External Lighting
        Relay 3
        Relay 4
        Relay 5

Climate

    Heating
        Relay 6
        Relay 7
        Relay 8
```

---

# Configuration

Current configuration

```python
MAX_RELAYS = 22

TOTAL_RELAYS = 22

SIMULATION_MODE = True

ACTIVE_LOW = True
```

GPIO mapping

```text
Relay 0  -> GPIO 0
Relay 1  -> GPIO 1
...
Relay 21 -> GPIO 21
```

---

# Typical Application Workflow

1. The Pico boots.
2. `boot.py` executes.
3. `main.py` starts.
4. Configuration is validated.
5. Wi-Fi connection is established.
6. The relay driver is created.
7. The HTTP server starts.
8. A browser requests the web application.
9. Static files are served.
10. The UI periodically requests relay states.
11. User actions invoke REST API calls.
12. The relay driver updates relay outputs.
13. The updated relay state is returned to the browser.

---

# Simulation Mode

Simulation mode allows the complete system to operate without any relay hardware.

Instead of switching GPIO pins, relay states are stored in memory and written to the console.

This mode is recommended during:

- UI development
- REST API development
- debugging
- demonstrations
- testing

Enable simulation by setting

```python
SIMULATION_MODE = True
```

---

# Electrical Notes

The Raspberry Pi Pico GPIO pins **must never drive relay coils directly**.

Always use one of the following:

- Relay module with integrated driver
- Transistor driver stage
- MOSFET driver stage
- Opto-isolated relay board

Relay coils must always include proper flyback protection.

---

# Current Limitations

The current implementation intentionally remains simple.

Current limitations include:

- HTTP only (no HTTPS)
- No authentication
- One request processed at a time
- Relay states are not persisted after reboot
- No scheduling
- No MQTT support
- No WebSocket updates

These limitations keep memory usage low and simplify deployment on the Pico 2 W.

---

# Possible Future Enhancements

The architecture has been designed to support future extensions with minimal changes.

Possible additions include

- HTTPS
- User authentication
- Role-based permissions
- Relay scheduling
- Timers
- Scenes
- Relay groups
- Persistent configuration storage
- MQTT integration
- WebSocket updates
- Event logging
- Audit trail
- Firmware update via browser
- Digital inputs
- Analogue inputs
- Sensor integration
- I²C relay expansion
- SPI relay expansion
- External configuration import/export

---

# License

This project is intended as a lightweight embedded relay controller example and may be freely adapted for personal or commercial projects.

