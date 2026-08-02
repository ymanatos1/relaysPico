# RelayHub

> Embedded Automation Platform for Raspberry Pi Pico 2 W

## Table of Contents
- Project Overview
- Main Features
- Hardware Requirements
- Software Architecture
- Project Structure
- Pico Architecture
- Browser Architecture
- Data Model
- Relay Management
- Scheduler Architecture
- Controller Modes
- Time & Timezone Strategy
- Synchronization Strategy
- REST API
- Configuration
- Persistent Storage
- Browser UI
- System Log
- Simulation & Preview
- Memory & Performance
- Deployment
- Development Guidelines
- Current Limitations
- Future Roadmap

## Project Overview
RelayHub is an embedded automation platform built around a Raspberry Pi Pico 2 W running MicroPython. The Pico is the authoritative controller for relay outputs, scheduling, persistent configuration and runtime state. A browser application provides monitoring, configuration and failover operation through a REST API.

## Main Features
- Applications → Sets → Relays hierarchy
- Pico autonomous scheduler
- Browser failover scheduler
- Connected / Failover / Preview modes
- REST API
- Dynamic Bootstrap UI
- Persistent scheduler configuration
- UTC RTC with configurable controller timezone
- Dynamic System Log
- Simulation mode

## Hardware Requirements
- Raspberry Pi Pico 2 W
- Relay board
- Optional DS3231 RTC
- Wi-Fi

## Software Architecture
Two major parts:
- Pico firmware (relay control, scheduler, REST API, persistence)
- Browser application (UI, monitoring, configuration, failover)

The Pico is always authoritative while connected.

## Project Structure
micropython/: firmware
www/: browser application
README.md: project documentation

## Pico Architecture
Responsibilities:
- GPIO control
- Scheduler
- Time service
- Persistence
- REST API

## Browser Architecture
Modules:
- core
- controllers
- services
- ui

Uses an Event Bus and service-oriented architecture.

## Data Model
Application -> Set -> Relay

Each Set owns:
- enable flag
- weekdays
- start time
- duration
- relays

## Relay Management
Each relay has:
- logical id
- GPIO pin
- ACTIVE_LOW support
- runtime state

## Scheduler Architecture
Pico scheduler:
- autonomous
- authoritative

Browser scheduler:
- Preview mode
- Failover mode only

## Controller Modes
Connected
Failover
Preview

## Time & Timezone Strategy
- Pico RTC stores UTC.
- Scheduler evaluates in Controller Timezone.
- Browser timezone is presentation only.
- Browser never silently changes controller timezone.

## Synchronization Strategy
Polling synchronizes:
- relays
- scheduler
- controller time
- availability

Failover precedence:
1. Cached Pico configuration
2. Browser configuration
3. Defaults

## REST API
GET/PUT relays
GET/PUT scheduler
GET/PUT time

## Configuration
Pico: config.py
Browser: config.js

## Persistent Storage
Pico JSON configuration
Browser localStorage
Cached Pico configuration

## Browser UI
Header
Status
Applications
Sets
Controller State
System Log

## System Log
Verbose
Warning
Error

Newest-first ordering.
Configurable history.
Dynamic height.

## Simulation & Preview
Simulation: firmware without hardware.
Preview: browser without Pico.

## Memory & Performance
Browser-only features remain in browser memory.
Pico keeps scheduler and REST API lightweight.

## Deployment
Flash firmware
Upload files
Configure Wi-Fi
Test

## Development Guidelines
Keep Pico simple.
Keep browser modular.
Update README with architecture changes.

## Current Limitations
No authentication.
No MQTT.
No WebSockets.

## Future Roadmap
Authentication
MQTT
WebSockets
Multi-controller
Import/Export
Audit history
