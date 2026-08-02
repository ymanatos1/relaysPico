# REST API

**Status:** 🟡 Under Testing

[Back to README](../README.md)

## Overview

RelayHub exposes a compact JSON REST API.

The API is intentionally simple:

- HTTP;
- JSON;
- stateless requests where practical;
- one request processed at a time;
- small response payloads.

## General response rules

Successful responses use JSON.

Errors use:

```json
{
  "error": "Description"
}
```

Typical status codes:

- `200 OK`
- `400 Bad Request`
- `404 Not Found`
- `405 Method Not Allowed`
- `500 Internal Server Error`

## GET /api/relays

Returns all relay states.

### Response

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

The `states` array is indexed by relay number.

## GET /api/relays/{relayNumber}

Returns one relay.

### Example

```http
GET /api/relays/5
```

### Response

```json
{
  "number": 5,
  "state": true
}
```

## PUT /api/relays/{relayNumber}

Changes one relay.

### Request

```json
{
  "state": true
}
```

### Response

```json
{
  "number": 5,
  "state": true
}
```

### Validation

The API rejects:

- missing state;
- non-boolean state;
- relay number outside configured range.

## Turn OFF All Relays

Depending on the implementation version, this may use:

- a dedicated endpoint; or
- one update per relay.

A dedicated endpoint is preferable for reducing network operations.

## GET /api/scheduler

Returns the global scheduler state and all Set schedules.

### Representative response

```json
{
  "enabled": true,
  "intervalSeconds": 30,
  "timezone": {
    "name": "Europe/Athens"
  },
  "timeValid": true,
  "timeSynchronized": true,
  "sets": [
    {
      "applicationId": "lighting",
      "setId": "internal",
      "enabled": true,
      "relayNumbers": [0, 1, 2],
      "days": [1, 2, 3, 4, 5],
      "startTime": "08:00",
      "durationMinutes": 60,
      "scheduledState": false
    }
  ]
}
```

The exact timezone fields depend on the current implementation version.

## PUT /api/scheduler

Updates global scheduler settings.

### Start

```json
{
  "enabled": true
}
```

### Stop

```json
{
  "enabled": false
}
```

The Pico persists the result.

Stopping the scheduler does not automatically change current relay states.

## GET /api/scheduler/sets/{applicationId}/{setId}

Returns one Set schedule.

### Example

```http
GET /api/scheduler/sets/lighting/internal
```

## PUT /api/scheduler/sets/{applicationId}/{setId}

Updates one Set.

### Request

```json
{
  "enabled": true,
  "days": [1, 2, 3, 4, 5],
  "startTime": "08:00",
  "durationMinutes": 60
}
```

The endpoint should validate:

- Application exists;
- Set exists;
- weekdays are valid;
- start time is valid;
- duration is positive and within configured limits.

After a successful update, the Pico should:

1. persist configuration;
2. run or schedule an immediate evaluation;
3. return the accepted configuration.

## POST /api/scheduler/run

Runs one immediate Pico scheduler cycle.

### Response

```json
{
  "executed": true,
  "changedRelays": [0, 1, 2]
}
```

If no changes were needed:

```json
{
  "executed": true,
  "changedRelays": []
}
```

## GET /api/time

Returns controller time information.

### Representative response

```json
{
  "utcDateTime": "2026-08-02T03:30:00Z",
  "controllerLocalDateTime": "2026-08-02T06:30:00",
  "timezone": "Europe/Athens",
  "currentUtcOffsetMinutes": 180,
  "daylightSavingActive": true,
  "valid": true,
  "synchronized": true
}
```

## PUT /api/time

Synchronizes controller time or explicitly updates supported time configuration.

### Browser synchronization request

```json
{
  "dateTime": "2026-08-02T06:30:00",
  "utcOffsetMinutes": 180
}
```

A newer timezone-aware request may include:

```json
{
  "utcDateTime": "2026-08-02T03:30:00Z",
  "timezone": {
    "name": "Europe/Athens",
    "rule": {
      "standardOffsetMinutes": 120,
      "daylightOffsetMinutes": 180
    }
  }
}
```

The controller should distinguish:

- UTC clock correction;
- explicit Controller Timezone configuration.

Ordinary interactions must not silently replace Controller Timezone.

## Static files

The same HTTP server hosts:

- `/`
- `/index.html`
- JavaScript files;
- CSS;
- other web assets.

MIME types should be set appropriately.

## Timeouts

Client connections use timeouts to prevent one stalled browser from blocking the server indefinitely.

The server accept loop uses a short timeout so the Pico scheduler can run cooperatively.

## Multi-user behaviour

The API does not maintain one scheduler state per user.

All connected browsers operate on the same Pico state.

Polling allows browsers to detect changes made by other users.

## Security limitations

Current baseline limitations:

- no HTTPS;
- no authentication;
- no authorization;
- local-network trust assumption.

Do not expose the controller directly to the public Internet.

## API testing checklist

- valid relay reads;
- relay range errors;
- invalid JSON;
- unsupported method;
- scheduler start/stop;
- Set update validation;
- persistence after restart;
- immediate scheduler run;
- time invalid and valid states;
- concurrent browser polling;
- slow or disconnected client;
- Pico recovery.
