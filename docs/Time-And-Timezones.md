# Time and Timezones

**Status:** 🟡 Under Testing

[Back to README](../README.md)

## Purpose

This document defines how RelayHub represents time and how scheduling remains consistent for users in different browser timezones.

## Core rules

- Pico RTC stores UTC.
- Schedules are expressed in Controller Timezone local wall-clock time.
- Browser timezone is informational while connected.
- Preview mode uses browser-local time.
- A browser must not silently replace Controller Timezone.
- All connected users edit the same controller-local schedule.

## UTC RTC

UTC is timezone-independent.

Storing UTC avoids:

- changing RTC values for daylight saving;
- ambiguity during repeated local times;
- dependence on the location of the connected browser.

NTP normally provides UTC.

## Controller Timezone

The Controller Timezone belongs to the physical installation.

Example:

```text
Europe/Athens
```

A schedule at 08:00 means 08:00 at the installation.

## Browser Timezone

A browser identifies its timezone using:

```javascript
Intl.DateTimeFormat()
    .resolvedOptions()
    .timeZone
```

Its current UTC offset can be read with:

```javascript
-new Date().getTimezoneOffset()
```

This browser information is not authoritative for controller scheduling.

## Multi-user example

Controller:

```text
Europe/Athens
```

User A:

```text
Europe/Athens
```

User B:

```text
America/New_York
```

Both users see and edit the same stored start time:

```text
08:00 Europe/Athens
```

User B may also be shown the current local difference, but the stored value is not converted into a different permanent schedule.

## Why recurring schedules remain local wall-clock rules

A weekly schedule is not one timestamp.

It means:

```text
Every selected weekday at HH:MM in Controller Timezone
```

Storing one UTC equivalent would be incorrect because daylight-saving changes can change the UTC equivalent during the year.

## Controller timezone rule

The design supports a named timezone plus a compact rule definition.

The default may be Greek time.

Conceptually:

```json
{
  "name": "Europe/Athens",
  "standardOffsetMinutes": 120,
  "daylightOffsetMinutes": 180,
  "dst": {
    "enabled": true,
    "start": {
      "month": 3,
      "weekday": 6,
      "occurrence": -1,
      "hourUtc": 1
    },
    "end": {
      "month": 10,
      "weekday": 6,
      "occurrence": -1,
      "hourUtc": 1
    }
  }
}
```

The Pico must validate browser-supplied or persisted rules.

## Browser-provided timezone information

A browser can reliably provide:

- timezone name;
- current offset;
- current UTC time;
- current local time.

Browsers do not expose a full portable DST-rule object directly. Any rule sent by the browser must come from application configuration or a supported rule table.

## Controller-time notice

Connected mode uses a blue notice.

It identifies:

- Pico timezone;
- browser timezone;
- current difference.

The difference is calculated for the current instant because two timezones may change DST on different dates.

## Preview mode

When:

- Pico is unavailable;
- no Pico cache exists;

all times are interpreted in browser-local time.

The notice states that Preview mode is using the browser timezone.

## Failover mode

When a Pico cache exists, failover continues using the cached Controller Timezone and rule.

This prevents a remote browser from changing the meaning of cached schedules.

## NTP

At startup the Pico attempts NTP synchronization.

NTP supplies UTC, not a regional timezone.

Therefore Controller Timezone configuration remains necessary.

## Browser clock synchronization

When Pico time is invalid, the browser may send:

- UTC instant;
- local date/time;
- current browser offset.

UTC is safe to compare between different users because it identifies one instant.

The browser must not use ordinary clock synchronization to replace Controller Timezone.

## Clock-drift handling

A practical strategy is:

- small difference: ignore;
- moderate difference: log warning;
- large difference and NTP unavailable: optionally accept browser UTC correction.

NTP should remain the preferred source.

## Pico RTC limitation

The Pico internal RTC is not battery-backed.

After a power loss:

- RTC may be invalid;
- NTP is attempted;
- a browser may synchronize time if necessary.

For long autonomous offline operation, use a battery-backed RTC such as DS3231.

## Daylight saving

The current offset is calculated from:

- UTC instant;
- Controller Timezone rule.

The authoritative configuration is the timezone name and rule, not one fixed numeric offset.

## Validation

The Pico should reject timezone data with:

- invalid months;
- invalid weekdays;
- invalid occurrence;
- unreasonable offsets;
- missing transition fields;
- malformed names.

## Persistence

The Controller Timezone and rule should persist with controller configuration.

The browser cache should include them so Failover reproduces the same schedule semantics.

## Testing priorities

- Athens standard time;
- Athens daylight time;
- DST start boundary;
- DST end boundary;
- browser in same timezone;
- browser in different timezone;
- no browser;
- invalid RTC;
- NTP failure;
- Pico restart;
- failover with cached timezone;
- Preview with no cache.
