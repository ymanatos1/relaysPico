
# Comparative Architecture Study — Reference Irrigation Controller

**Status:** 🟡 Under Testing

[Back to RelayHub README](../README.md)

## Purpose

This document reviews the supplied Raspberry Pi Pico 2 W irrigation controller and compares it with RelayHub. The goal is to identify the reference project's strengths, weaknesses, operational risks, memory characteristics, and useful ideas for RelayHub.

The assessment is based only on the supplied `main.py`, `dashboard.html`, and project README.

## 1. Reference Project Summary

The reference project is a dedicated smart-irrigation controller for a Raspberry Pi Pico 2 W and relay board. It uses:

- MicroPython;
- `uasyncio`;
- a static IP;
- two zones;
- two valve outputs per zone;
- two daily schedule times per zone;
- per-zone watering duration;
- an every-X-days interval;
- manual zone start;
- a hardware watchdog;
- startup and midnight NTP synchronization;
- a server-rendered HTML dashboard;
- a small in-memory rolling log.

The implementation is intentionally compact: most firmware responsibilities are concentrated in `main.py`, while the UI is a small HTML template.

## 2. Overall Assessment

The irrigation project is a good focused prototype. It is readable, compact, and appropriate for demonstrating an autonomous Pico-based irrigation controller.

Its strongest aspects are:

- straightforward code;
- low conceptual overhead;
- hardware watchdog usage;
- cooperative asynchronous execution;
- explicit initial relay state;
- periodic NTP synchronization;
- sequential valve activation;
- bounded logs.

Its main weaknesses are:

- no persistent web configuration;
- fixed timezone offset;
- exact-minute schedule matching;
- blocked startup while waiting for Wi-Fi and NTP;
- uncontrolled manual task creation;
- possible scheduler blocking;
- state-changing GET requests;
- repeated full-page HTML string replacement;
- limited multi-user synchronization;
- no structured REST API;
- no formal health/status endpoint.

The project should be considered a prototype until its unattended-operation risks are addressed.

## 3. Strengths

### 3.1 Simplicity

The complete runtime can be understood quickly. For a small dedicated system, this is valuable:

- fewer modules;
- fewer abstractions;
- direct control flow;
- easy tracing from HTTP action to valve output;
- low framework overhead.

RelayHub should preserve this spirit even though its wider scope justifies modularity.

### 3.2 Hardware watchdog

The project enables an 8-second watchdog and feeds it throughout long operations.

Benefits:

- recovery from a stalled event loop;
- recovery from some network hangs;
- restart after unexpected blocking;
- improved unattended resilience.

RelayHub should adopt configurable watchdog support.

### 3.3 Cooperative concurrency with `uasyncio`

The project uses cooperative tasks for:

- web requests;
- scheduler monitoring;
- watering;
- watchdog maintenance;
- Wi-Fi/NTP retry loops.

This allows long watering cycles without freezing the HTTP server.

The idea is strong, although task ownership and duplicate-execution protection need improvement.

### 3.4 Explicit safe pin initialization

Valve outputs are initialized immediately to the assumed OFF level. This is good embedded practice.

RelayHub should retain a formal startup order:

1. configure GPIO;
2. force all logical outputs OFF;
3. load configuration;
4. initialize time;
5. start scheduler;
6. start network services.

RelayHub's `ACTIVE_LOW` abstraction is stronger because it does not assume LOW always means OFF.

### 3.5 Periodic NTP synchronization

The project synchronizes at startup and attempts another synchronization at midnight.

This shows awareness that controller clocks drift. RelayHub should include periodic NTP maintenance with a configurable interval and retry strategy.

### 3.6 Bounded logs

The project keeps only the last approximately 25 log lines. The implementation creates temporary allocations, but the design principle is correct: embedded logs must be bounded.

### 3.7 Sequential valve activation

Valves are opened one after another rather than all at once. This can reduce:

- hydraulic shock;
- current spikes;
- pump loading;
- simultaneous contactor activation.

RelayHub should consider optional Set-level relay sequencing.

## 4. Weaknesses

### 4.1 Monolithic firmware

`main.py` mixes:

- credentials;
- network settings;
- GPIO;
- runtime configuration;
- scheduling;
- logging;
- watchdog;
- time;
- HTML rendering;
- query parsing;
- HTTP routing;
- startup.

This is acceptable at small scale, but changes become increasingly coupled.

RelayHub's separation of relay control, scheduler, persistence, time, API, configuration, and browser concerns is more maintainable.

### 4.2 Fixed irrigation-specific data model

The project assumes:

- exactly two zones;
- exactly two schedules per zone;
- irrigation-specific day intervals;
- hard-coded zone iteration.

RelayHub's Applications → Sets → Relays model is more generic and extensible.

### 4.3 No persistent configuration

Web changes update only the in-memory `CONFIG` dictionary.

After reset, power loss, watchdog restart, or crash, the system loses:

- duration;
- interval;
- schedule times;
- schedule enable flags;
- `last_watered_day`.

This is a major unattended-operation risk.

### 4.4 Fixed UTC offset

`TIMEZONE_OFFSET_HOURS = 2` does not support DST.

For Greece, schedules will be wrong by one hour during part of the year.

RelayHub's UTC RTC plus Controller Timezone rule is superior.

### 4.5 Exact-minute scheduler matching

The scheduler requires the current hour and minute to exactly match a configured time.

Schedules may be missed because of:

- long watering cycles;
- delayed event-loop execution;
- NTP correction;
- reboot;
- garbage collection;
- slow requests.

A robust scheduler should detect whether a schedule became due across an interval, not only test exact equality.

### 4.6 Startup blocked by Wi-Fi and NTP

The scheduler and HTTP server start only after both Wi-Fi and NTP succeed.

After reboot, irrigation remains disabled if:

- the router is unavailable;
- Internet access is unavailable;
- DNS fails;
- NTP cannot be reached.

Local control should start independently whenever RTC time is valid.

### 4.7 State-changing GET requests

The project uses GET URLs for configuration changes and manual watering.

This can lead to:

- replay on refresh;
- browser history reuse;
- accidental prefetch;
- unintended repeated execution.

RelayHub's use of PUT/POST JSON endpoints is preferable.

### 4.8 Server-side template replacement

Every dashboard request:

1. reads the full HTML file;
2. performs many immutable-string replacements;
3. encodes the full response.

This is acceptable for a tiny page, but it creates temporary allocation spikes and fragmentation risk. Static HTML plus JSON APIs scale better.

### 4.9 Weak input validation

The query parser performs basic splitting and direct integer conversion.

It does not fully handle:

- URL decoding;
- malformed parameters;
- invalid numbers;
- out-of-range values;
- repeated separators;
- unexpected values.

## 5. Reliability Risks

### 5.1 Duplicate manual watering tasks

Each manual action creates a new `execute_watering()` task without checking whether the zone is already running.

Possible effects:

- overlapping tasks;
- contradictory GPIO writes;
- excessive watering;
- growing task memory;
- unclear logs;
- one task closing a valve another task expects to remain open.

**Recommendation:** add a per-zone running flag or task reference, reject duplicate starts, and use `try/finally` to force safe valve shutdown.

### 5.2 Scheduler blocking and missed events

The scheduler awaits an entire zone watering cycle. If Zone A runs for 20 minutes, Zone B may not be evaluated during that period.

**Recommendation:** separate schedule detection from controlled operation execution using a queue or guarded background tasks.

### 5.3 Outputs may remain active after exceptions

Valve OFF operations are not protected by `finally`.

**Recommendation:** every physical-operation routine must guarantee output shutdown in `finally`.

### 5.4 Reset can cause duplicate watering

`last_watered_day` is not persisted.

A reset can make the controller forget that watering already occurred.

**Recommendation:** persist last execution identities where schedule semantics require it.

### 5.5 Network outage disables startup

The project waits indefinitely for Wi-Fi and NTP before starting automation.

**Recommendation:** start local automation first, retry networking in the background, and add a battery-backed RTC if offline recovery matters.

### 5.6 Fixed timezone offset causes seasonal errors

**Recommendation:** use Controller Timezone rules, not a fixed offset.

### 5.7 Midnight NTP logic may repeat

The midnight check depends on `hr == 0 and mn == 0`.

**Recommendation:** track last successful synchronization or use monotonic elapsed time.

### 5.8 Watchdog false resets

An 8-second watchdog may be too short for worst-case filesystem, network, or garbage-collection pauses.

**Recommendation:** measure worst-case latency and feed only after meaningful progress.

### 5.9 Static IP fragility

A hard-coded static IP can conflict with another device or become invalid after network changes.

**Recommendation:** support DHCP by default and optional validated static configuration.

### 5.10 Long-term fragmentation

Repeated HTML replacement, encoding, query parsing, log reconstruction, and task creation can fragment the heap.

**Recommendation:** expose `gc.mem_free()` and `gc.mem_alloc()`, use fixed-size structures, and perform soak tests.

## 6. Memory Characteristics

The project is small enough to fit comfortably in Pico 2 W memory under normal conditions.

The largest memory consumers are likely:

- MicroPython runtime;
- Wi-Fi stack;
- `uasyncio`;
- TCP sockets;
- HTML response generation;
- temporary strings;
- coroutine tasks.

The zone configuration and four Pin objects are small.

### Main temporary allocation spikes

- full HTML read;
- repeated `replace()` operations;
- full response encoding;
- log split/join;
- query parsing;
- overlapping tasks.

The main long-term concern is heap fragmentation rather than immediate exhaustion.

## 7. Full Comparison with RelayHub

| Area | Irrigation Controller | RelayHub |
|---|---|---|
| Purpose | Dedicated irrigation | Generic relay automation |
| Data model | Fixed zones/valves | Applications → Sets → Relays |
| Relay capacity | Four configured valves | Configurable, currently up to 22 |
| Firmware organization | Mostly monolithic | Modular |
| Scheduler | Pico only | Pico authoritative + browser fallback |
| Schedule model | Two times + every-X-days | Weekdays + start time + duration |
| Persistence | No web-setting persistence | Pico persistence + browser cache |
| Failover | None | Browser Failover mode |
| Preview | None | Browser Preview mode |
| Time storage | UTC plus fixed offset | UTC RTC + Controller Timezone |
| DST | No | Designed for DST-aware rules |
| Multi-user model | Not defined | Pico authority + polling |
| API style | Query-string routes | JSON REST API |
| State-changing GET | Yes | Avoided |
| UI delivery | Server-side token replacement | Static browser app + JSON |
| Logging | Small Pico text log | Structured browser System Log |
| Log levels | No | Verbose / Warning / Error |
| Watchdog | Implemented | Recommended addition |
| NTP maintenance | Startup + midnight | Startup + recommended periodic resync |
| ACTIVE_LOW abstraction | No | Yes |
| Manual task protection | No | Can be added through ownership rules |
| Health endpoint | No | Recommended |
| Memory diagnostics | No | Recommended |
| Unattended readiness | Prototype-level | Stronger design, still under testing |
| Extensibility | Limited | High |

## 8. What RelayHub Already Does Better

### Generic model

RelayHub can support irrigation, lighting, heating, pumps, contactors, and other relay scenarios without rewriting the scheduler.

### Persistent scheduler configuration

RelayHub keeps schedule changes across reset.

### Controller authority

All browsers observe one physical-controller state.

### Failover

The browser can temporarily evaluate cached schedules.

### Timezone handling

RelayHub separates UTC, Controller Timezone, and Browser Timezone.

### API design

RelayHub uses explicit JSON endpoints rather than state-changing query-string links.

### Browser modularity

RelayHub provides:

- controller modes;
- Event Bus;
- services;
- modular UI;
- cache;
- structured logs.

## 9. What RelayHub Should Adopt

### 9.1 Configurable hardware watchdog

Suggested configuration:

```python
WATCHDOG_ENABLED = True
WATCHDOG_TIMEOUT_MS = 12000
```

The timeout should be based on measured worst-case operations.

### 9.2 Formal startup sequence

Recommended order:

1. initialize safe GPIO;
2. load static configuration;
3. load persistent scheduler;
4. initialize time service;
5. determine time validity;
6. start local scheduler;
7. start HTTP/API service;
8. establish/retry Wi-Fi;
9. synchronize NTP when available;
10. publish health status.

### 9.3 Periodic NTP synchronization

Add:

- configurable interval;
- retry backoff;
- last-success timestamp;
- warnings after repeated failures;
- scheduler reevaluation after large time corrections.

### 9.4 `/api/status`

Recommended fields:

```json
{
  "uptimeSeconds": 86400,
  "freeHeapBytes": 118000,
  "allocatedHeapBytes": 92000,
  "wifiConnected": true,
  "ipAddress": "192.168.0.50",
  "timeValid": true,
  "lastNtpSyncUtc": "2026-08-02T03:00:00Z",
  "schedulerEnabled": true,
  "lastSchedulerRunUtc": "2026-08-02T05:15:30Z",
  "simulationMode": false,
  "watchdogEnabled": true,
  "resetCause": "power_on"
}
```

### 9.5 Uptime and reset cause

Useful for detecting:

- watchdog resets;
- unexpected power loss;
- software resets;
- long-term instability.

### 9.6 Pico heap monitoring

Expose:

```python
gc.mem_free()
gc.mem_alloc()
```

through status and periodic health checks.

### 9.7 Optional relay sequencing

Suggested Set configuration:

```json
{
  "activationMode": "sequential",
  "activationDelayMs": 500,
  "deactivationMode": "reverse-sequential"
}
```

Possible modes:

- simultaneous;
- sequential;
- reverse sequential;
- custom order.

### 9.8 Health monitoring

Periodic checks should include:

- heap;
- Wi-Fi;
- RTC validity;
- synchronization age;
- scheduler last-run age;
- persistence errors;
- watchdog state.

### 9.9 Long-duration soak testing

Run at least 7–14 days with:

- repeated page loads;
- setting updates;
- Wi-Fi outages;
- router restarts;
- NTP failures;
- manual operations;
- power cycles;
- overlapping schedule times.

Record:

- uptime;
- free heap;
- reset cause;
- active tasks;
- last NTP sync;
- last scheduler run;
- errors.

## 10. What RelayHub Should Not Adopt

- fixed UTC offsets;
- exact-minute schedule triggers;
- startup blocked until NTP;
- GET requests for physical actions;
- full HTML rebuilding on Pico;
- uncontrolled asynchronous task creation;
- one-file firmware architecture;
- in-memory-only configuration.

## 11. Priority Recommendations

### High priority

1. Hardware watchdog.
2. Formal safe startup sequence.
3. Periodic NTP synchronization.
4. `/api/status`.
5. Heap, uptime, and reset-cause diagnostics.
6. Long-duration soak testing.

### Medium priority

1. Optional relay sequencing.
2. Controller health monitor.
3. DHCP/static IP configuration.
4. Pico-side bounded event log.
5. Configuration checksum.

### Lower priority

1. `uasyncio` migration.
2. Persisted audit history.
3. Detailed performance statistics.
4. Central multi-controller dashboard.

## 12. Unattended-Operation Checklist

Before trusting either project with unattended physical control:

- verify relay polarity;
- verify safe GPIO state during reset;
- force outputs OFF after exceptions;
- persist configuration;
- persist last-run state where required;
- prevent duplicate operations;
- validate all input;
- recover from Wi-Fi failure;
- recover from NTP failure;
- recover from Pico reset;
- monitor heap;
- test repeated browser access;
- test power cycling;
- test DST transitions;
- test overlapping schedules;
- test manual action during scheduled operation;
- perform a multi-day soak test.

## 13. Final Assessment

The reference irrigation controller is a strong compact prototype. Its most valuable ideas are:

- hardware watchdog;
- cooperative asynchronous execution;
- explicit GPIO initialization;
- periodic NTP maintenance;
- sequential valve operation;
- bounded logging.

Its main risks are:

- overlapping tasks;
- lack of persistence;
- blocked startup;
- fixed timezone offset;
- exact-minute scheduling;
- GET-based state changes;
- repeated full-page string generation;
- insufficient unattended-operation safeguards.

RelayHub should preserve its stronger modular, persistent, timezone-aware, multi-user, and failover architecture while adopting the reference project's best operational ideas.

## Related Documentation

- [RelayHub README](../README.md)
- [Browser and Pico Architecture](Browser-And-Pico-Architecture.md)
- [Scheduler](Scheduler.md)
- [Time and Timezones](Time-And-Timezones.md)
- [REST API](REST-API.md)
