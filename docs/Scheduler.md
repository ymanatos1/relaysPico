# Scheduler

**Status:** 🟡 Under Testing

[Back to README](../README.md)

## Purpose

The scheduler automatically switches every Relay Set according to weekdays, start time and ON duration.

Scheduling belongs to Sets rather than individual Relays. Every relay in a Set receives the same scheduled target state.

## Scheduler data model

A Set schedule contains:

```json
{
  "enabled": true,
  "days": [1, 2, 3, 4, 5],
  "startTime": "08:00",
  "durationMinutes": 60
}
```

The actual API structure also identifies the Application and Set and includes relay numbers.

## Global scheduler enable flag

RelayHub has one global scheduler state.

When disabled:

- no scheduler cycles change relays;
- existing relay states remain unchanged;
- manual relay control remains available.

## Set enable flag

Each Set has its own enable flag.

When disabled:

- its scheduler target is OFF;
- its main UI body is collapsed;
- its Complete Controller State entry remains visible but disabled;
- the Set is excluded from normal scheduled activation.

## Weekdays

Weekdays are stored numerically.

JavaScript normally uses:

```text
0 = Sunday
1 = Monday
...
6 = Saturday
```

Python weekday conventions must be normalized so both runtimes evaluate the same day.

## Start time

`startTime` is a controller-local wall-clock time.

It is not stored as a permanent UTC time because the UTC equivalent can change across daylight-saving transitions.

## Duration

`durationMinutes` determines how long all relays in the Set remain ON after the scheduled start.

Changing the duration must trigger or be followed by an immediate scheduler evaluation so that a Set is corrected even when the start time has already passed.

## Pico scheduler

The Pico scheduler is authoritative during Connected mode.

It:

- loads persisted configuration;
- evaluates all Sets periodically;
- reads current relay states;
- changes only mismatching relays;
- persists user updates;
- continues without browsers.

## Cooperative execution

The HTTP server remains simple and blocking, but socket accept uses a short timeout. This allows the main loop to alternate between:

- accepting HTTP requests;
- running scheduled checks.

No heavyweight asynchronous framework is required.

## Browser scheduler

The browser scheduler is used in:

- Preview mode;
- Failover mode.

It evaluates the same Set-level rules at a configurable interval, typically 30 seconds.

It runs only while the page remains open.

## Scheduler start and stop

### Connected mode

Start:

```http
PUT /api/scheduler
```

with:

```json
{
  "enabled": true
}
```

Stop sends the same endpoint with `false`.

The Pico persists the value.

### Failover or Preview mode

The same UI controls modify browser-local scheduler state and start or stop the browser timer.

## Immediate scheduler run

RelayHub provides:

```http
POST /api/scheduler/run
```

This is useful after:

- scheduler configuration changes;
- enabling a Set;
- changing weekdays;
- changing start time;
- changing duration;
- time synchronization.

## Target-state evaluation

A Set target is ON when all conditions are true:

- global scheduler enabled;
- Set enabled;
- today is selected;
- current controller-local time is within the scheduled interval.

Otherwise its target is OFF.

## Crossing midnight

A robust evaluation treats schedules as intervals in a weekly timeline. This allows a duration to cross midnight or even a week boundary.

The browser implementation can compare current week-minute against every selected start week-minute.

The Pico implementation must use equivalent logic.

## Relay correction

Every cycle compares target state with actual relay state.

This is important because:

- the Pico may restart;
- power may fail;
- a user may manually change a relay;
- browser failover may have changed local state;
- external conditions may leave relays inconsistent.

The scheduler corrects mismatches rather than assuming previous commands succeeded.

## Failover configuration precedence

The browser uses:

1. latest cached Pico scheduler;
2. browser-local scheduler;
3. configured defaults.

## Reconnection

When Pico connectivity returns:

1. browser scheduler stops;
2. Pico scheduler state is loaded;
3. Pico relay state is loaded;
4. Pico becomes authoritative.

Browser-only changes are not automatically pushed into the Pico because doing so could overwrite newer controller state.

## Persistence

Pico configuration is stored in:

```text
/scheduler_config.json
```

Persistence includes:

- global enabled state;
- Set enable states;
- weekdays;
- start times;
- durations;
- controller time-related configuration where applicable.

## UI behaviour

The scheduler button text communicates execution ownership:

- Pico scheduler running;
- Browser scheduler running;
- Scheduler stopped.

Each Set panel exposes:

- Enabled;
- weekday checkboxes;
- Start Time;
- ON Duration.

## Turn OFF All Relays

Turn OFF All is a manual operation separate from scheduler enable state.

A running scheduler may switch relays on again at its next evaluation if the current schedule requires them to be ON.

## Multiple users

Each browser polls the Pico scheduler.

Therefore:

- changes made by one browser appear in others;
- Start/Stop changes propagate;
- Set enable changes propagate;
- schedule changes refresh the Pico cache in each browser.

## Logging

Verbose messages include:

- scheduler load;
- scheduler update;
- scheduler start;
- scheduler stop;
- local cycle start;
- relays changed;
- no changes required;
- failover activation.

Warnings include:

- Pico unavailable;
- no Pico cache;
- invalid configuration.

Errors include:

- failed update;
- invalid API response;
- persistence failure reported by the Pico.

## Testing priorities

The scheduler should be tested for:

- exact start time;
- exact end time;
- duration changes after start;
- midnight crossing;
- week crossing;
- disabled Set;
- stopped global scheduler;
- manual relay change;
- Pico restart;
- browser failover;
- Pico reconnection;
- multiple browser changes.
