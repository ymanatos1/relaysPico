# Browser and Pico Architecture

**Status:** 🟡 Under Testing

[Back to README](../README.md)

## Purpose

This document describes how the Pico firmware and browser application divide responsibilities, exchange state and recover from communication failure.

## Architectural boundary

The Pico is the embedded controller.

The browser is a management client and temporary failover runtime.

The browser must not be required for normal autonomous relay operation.

## Pico responsibilities

The Pico owns:

- relay outputs;
- relay runtime state;
- autonomous scheduler execution;
- scheduler persistence;
- controller time;
- controller timezone semantics;
- REST API;
- static-file hosting;
- safe hardware initialization.

## Browser responsibilities

The browser owns:

- user interface;
- configuration editing;
- state visualization;
- polling;
- diagnostics;
- latest-Pico-configuration cache;
- Preview mode;
- temporary Failover mode.

## Authority

While connected, Pico data is authoritative.

This rule prevents different browsers from creating independent conflicting controller states.

On every successful synchronization:

- Pico relay state replaces browser relay state;
- Pico scheduler configuration replaces browser scheduler values;
- the latest Pico scheduler configuration is cached;
- the browser scheduler remains stopped.

## Browser modular structure

### Core

Core modules define:

- controller modes;
- log levels;
- Event Bus.

### Controllers

Controller-related modules manage:

- current operating mode;
- Pico reachability;
- transitions between Connected, Failover and Preview.

### Services

Services include:

- polling;
- time formatting;
- storage;
- logging;
- scheduler interaction.

### UI modules

UI modules render:

- status notices;
- System Log;
- Application tabs;
- Sets;
- relay indicators.

## Event Bus

The Event Bus reduces direct coupling.

Examples of events include:

- controller mode changed;
- log entry added;
- log cleared;
- relay state changed;
- scheduler changed.

Views subscribe to events rather than being directly controlled by networking code.

## Connected mode

Connected mode is active when the Pico API responds successfully.

The browser:

- reads relay state;
- reads scheduler state;
- sends relay updates;
- sends scheduler updates;
- updates its Pico cache;
- displays Pico timezone information.

The Pico:

- executes schedules;
- persists scheduler changes;
- controls GPIO;
- responds to all browsers.

## Failover mode

Failover mode is active when:

- the Pico is unavailable;
- a valid Pico scheduler configuration has previously been cached.

The browser:

- loads the cached Pico scheduler;
- preserves cached controller-timezone semantics;
- evaluates the cached schedule;
- updates local relay state;
- periodically tests Pico availability.

The browser does not claim permanent ownership. Failover is temporary.

## Preview mode

Preview mode is active when:

- the Pico is unavailable;
- no valid cached Pico configuration exists.

The browser uses:

- browser defaults;
- browser-local time;
- browser-local relay state.

Preview mode is intended for development and demonstration, not autonomous physical control.

## State transitions

### Connected to Failover

Triggered by failed Pico synchronization.

Actions:

1. Mark Pico unavailable.
2. Load latest cached Pico configuration.
3. Start browser scheduler if globally enabled.
4. Show failover notice.
5. Continue reconnection polling.

### Connected to Preview

Possible only when no valid Pico cache exists.

### Failover to Connected

Triggered by a successful Pico availability check.

Actions:

1. Stop browser scheduler.
2. Load Pico scheduler.
3. Load Pico relay state.
4. Update Pico cache.
5. Return UI to Connected mode.

### Preview to Connected

Same authority transfer as Failover to Connected.

## Polling

Polling is intentionally simple.

One polling cycle may:

- test Pico reachability;
- read all relays;
- read scheduler;
- update cache;
- update the UI;
- log the result.

Polling supports multiple browser clients without maintaining Pico-side sessions.

## Caching

Two browser scheduler stores are kept conceptually separate.

### Cached Pico configuration

A copy of the latest valid scheduler configuration read from the Pico.

Used first during Failover.

### Browser-local fallback configuration

Used only when no Pico cache exists.

Browser-only fallback edits do not overwrite the cached Pico configuration.

## Error handling

REST errors are:

- logged;
- shown to the user where appropriate;
- treated as potential loss of controller availability;
- prevented from silently corrupting cached Pico data.

Only validated Pico responses should refresh the cache.

## Why no browser authority while connected

Allowing every browser to become authoritative would create race conditions.

Examples:

- different browsers could use different timezones;
- different browsers could hold different schedules;
- a late browser could overwrite newer Pico state;
- multiple local schedulers could issue conflicting writes.

The single-authority Pico model avoids these problems.

## Why the server remains simple

The Pico server processes one request at a time.

This is appropriate because:

- users can wait briefly;
- the expected load is small;
- Pico RAM is limited;
- implementation simplicity is a priority;
- periodic polling does not require high concurrency.

## Browser-only versus Pico-resident functionality

Browser-only:

- System Log;
- layout;
- Bootstrap UI;
- filters;
- cached failover;
- client-local preview.

Pico-resident:

- physical relay control;
- autonomous scheduler;
- persistent controller configuration;
- controller time;
- REST API.

## Extension points

Possible future additions:

- controller interface implementations for ESP32 or Linux;
- WebSocket push;
- MQTT;
- authentication;
- central dashboard;
- configuration export/import.

Any extension should preserve the core rule: the physical controller owns physical runtime state.
