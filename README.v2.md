# Pico 2 W Autonomous Relay Controller

This version moves scheduling from the browser into the Pico 2 W.

## New Python modules

- `application_config.py`: applications, sets, relay mappings, and defaults.
- `scheduler.py`: autonomous cooperative scheduler.
- `scheduler_store.py`: persistent JSON configuration.
- `time_service.py`: NTP, RTC, local time, and browser time synchronization.

## Scheduler API

- `GET /api/scheduler`
- `PUT /api/scheduler`
- `GET /api/scheduler/sets/{applicationId}/{setId}`
- `PUT /api/scheduler/sets/{applicationId}/{setId}`
- `POST /api/scheduler/run`
- `GET /api/time`
- `PUT /api/time`

The browser now configures and monitors the Pico scheduler. Scheduling continues after all browsers close.

## Important

- Set Wi-Fi credentials in `config.py`.
- Start with `SIMULATION_MODE = True`.
- Scheduler settings persist in `/scheduler_config.json`.
- NTP is attempted at startup.
- If time is invalid, the first browser synchronizes Pico time through `/api/time`.
- The Pico RTC is not battery-backed. For autonomous operation through long offline power failures, add a battery-backed RTC such as DS3231.


## Hybrid scheduler behavior

The scheduler now has two execution modes:

- **Pico mode:** when the Pico is reachable, the Python scheduler is authoritative and continues running without any browser.
- **Browser fallback mode:** when the Pico is unavailable, `scheduler.js` runs the same schedule locally every 30 seconds while the browser page remains open.

The browser polls both:

- `GET /api/relays`
- `GET /api/scheduler`

at the configured polling interval. This allows every open browser to detect:

- relay changes made by another user;
- scheduler Start/Stop changes;
- changed days, start times, durations, or set enable flags;
- Pico restart or disconnection;
- Pico reconnection.

When the Pico becomes available again, the browser scheduler stops automatically and the Pico configuration becomes authoritative.


## Browser failover configuration precedence

Whenever the browser successfully reads `GET /api/scheduler`, it stores a validated copy of that Pico scheduler configuration in `localStorage`.

If the Pico later becomes unavailable, browser fallback uses:

1. the latest cached scheduler configuration previously read from the Pico;
2. browser-local fallback settings only when no Pico cache exists;
3. the defaults from `www/config.js` only when neither cache exists.

The cached Pico configuration is refreshed whenever polling detects scheduler changes made by another user. It is not overwritten by browser-only fallback edits.


## RelayHub v2 browser infrastructure

The browser code now includes modular infrastructure under:

- `www/core`
- `www/controllers`
- `www/services`
- `www/ui`

It introduces:

- explicit Connected, Failover, and Preview modes;
- an event bus;
- a structured logging service;
- controller-mode management;
- timezone status notices;
- bounded browser log history;
- a reusable polling service.

## System Log

The bottom System Log records Pico API traffic and browser application activity.

Levels:

- **Verbose** — green
- **Warning** — orange
- **Error** — red

The log provides filtering, Pause/Resume, Clear, Collapse/Expand, automatic scrolling, and a maximum history of 500 entries.


## Dynamic System Log height

The System Log automatically occupies the space between the lowest visible
application/set panel and the bottom of the browser viewport.

When a set is enabled or disabled, its body expands or collapses and CSS flex
layout recalculates the log height automatically. If the application content is
too tall to leave that space, the log keeps a minimum height of 220 px and the
page becomes scrollable.

Verbose logging now includes Pico availability checks, polling cycles, relay
synchronization and writes, scheduler configuration reads, local scheduler
cycles, cache/failover activity, set expansion/collapse, and global scheduler
operations.


## Newest-first log ordering

The System Log now inserts new messages at the top. Auto-scrolling to the
bottom is no longer required.

Log rows use three visible columns:

- time;
- source;
- message.

Severity is represented by the existing green, orange, or red row styling.

The maximum browser log history is configurable in `www/config.js`:

```javascript
maxLogEntries: 500
```

When this limit is exceeded, the oldest retained messages are removed.
