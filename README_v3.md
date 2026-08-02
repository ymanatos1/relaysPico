# Pico 2 W Autonomous Relay Controller

This version moves scheduling from the browser into the Pico 2 W.

## New Python modules

-   `application_config.py`: applications, sets, relay mappings, and
    defaults.
-   `scheduler.py`: autonomous cooperative scheduler.
-   `scheduler_store.py`: persistent JSON configuration.
-   `time_service.py`: NTP, RTC, local time, and browser time
    synchronization.

## Scheduler API

-   `GET /api/scheduler`
-   `PUT /api/scheduler`
-   `GET /api/scheduler/sets/{applicationId}/{setId}`
-   `PUT /api/scheduler/sets/{applicationId}/{setId}`
-   `POST /api/scheduler/run`
-   `GET /api/time`
-   `PUT /api/time`

The browser now configures and monitors the Pico scheduler. Scheduling
continues after all browsers close.

## Important

-   Set Wi-Fi credentials in `config.py`.
-   Start with `SIMULATION_MODE = True`.
-   Scheduler settings persist in `/scheduler_config.json`.
-   NTP is attempted at startup.
-   If time is invalid, the first browser synchronizes Pico time through
    `/api/time`.
-   The Pico RTC is not battery-backed. For autonomous operation through
    long offline power failures, add a battery-backed RTC such as
    DS3231.

## Time and timezone strategy

The controller always stores **UTC** in the Pico RTC.

The scheduler never evaluates schedules in UTC. Instead it converts UTC
into the configured **controller timezone** before evaluating weekdays
and start times.

The controller timezone represents the physical installation (for
example `Europe/Athens`) and is the single source of truth for all
schedules.

The browser may be in any timezone. Browser local time is used only for:

-   displaying the user's local time alongside the controller time;
-   initial preview mode;
-   optional clock synchronization when required.

The browser never silently changes the controller timezone.

When connected, the UI displays a blue status notice showing:

-   controller timezone;
-   browser timezone;
-   current offset difference.

## Hybrid scheduler behavior

The scheduler now has two execution modes:

-   **Pico mode:** when the Pico is reachable, the Python scheduler is
    authoritative and continues running without any browser.
-   **Browser fallback mode:** when the Pico is unavailable,
    `scheduler.js` runs the same schedule locally every 30 seconds while
    the browser page remains open.

The browser polls both:

-   `GET /api/relays`
-   `GET /api/scheduler`

at the configured polling interval. This allows every open browser to
detect:

-   relay changes made by another user;
-   scheduler Start/Stop changes;
-   changed days, start times, durations, or set enable flags;
-   Pico restart or disconnection;
-   Pico reconnection.

When the Pico becomes available again, the browser scheduler stops
automatically and the Pico configuration becomes authoritative.

## Browser failover configuration precedence

Whenever the browser successfully reads `GET /api/scheduler`, it stores
a validated copy of the Pico scheduler configuration in `localStorage`.

If the Pico later becomes unavailable, browser scheduling uses:

1.  the latest cached Pico scheduler configuration;
2.  browser-local fallback settings only if no Pico cache exists;
3.  defaults from `www/config.js` only if neither of the above exists.

This guarantees that failover continues using the controller timezone
and scheduler configuration rather than the current browser timezone.

## RelayHub v2 browser infrastructure

The browser code now includes modular infrastructure under:

-   `www/core`
-   `www/controllers`
-   `www/services`
-   `www/ui`

It introduces:

-   explicit Connected, Failover, and Preview modes;
-   an event bus;
-   a structured logging service;
-   controller-mode management;
-   timezone status notices;
-   bounded browser log history;
-   a reusable polling service.

## System Log

The System Log records Pico API activity and browser-side events.

Levels:

-   **Verbose** (green)
-   **Warning** (orange)
-   **Error** (red)

Features:

-   newest messages displayed first;
-   configurable maximum history (`maxLogEntries` in `www/config.js`);
-   filtering by severity;
-   Pause/Resume;
-   Clear;
-   Collapse/Expand;
-   time, source and message columns.

Verbose logging includes:

-   Pico availability checks;
-   polling cycles;
-   relay synchronization;
-   relay writes;
-   scheduler operations;
-   cache/failover transitions;
-   browser scheduler execution;
-   set enable/disable and collapse/expand actions.

## Dynamic System Log height

The System Log automatically occupies the space between the lowest
visible application/set panel and the bottom of the browser viewport.

When a set is enabled or disabled, its body expands or collapses and CSS
flex layout recalculates the log height automatically. If the
application content is too tall to leave that space, the log keeps a
minimum height of 220 px and the page becomes scrollable.

Verbose logging now includes Pico availability checks, polling cycles,
relay synchronization and writes, scheduler configuration reads, local
scheduler cycles, cache/failover activity, set expansion/collapse, and
global scheduler operations.

## Newest-first log ordering

The System Log now inserts new messages at the top. Auto-scrolling to
the bottom is no longer required.

Log rows use three visible columns:

-   time;
-   source;
-   message.

Severity is represented by the existing green, orange, or red row
styling.

The maximum browser log history is configurable in `www/config.js`:

``` javascript
maxLogEntries: 500
```

When this limit is exceeded, the oldest retained messages are removed.
