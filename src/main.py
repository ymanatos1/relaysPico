import gc
import time
import network

from config import (
    WIFI_SSID,
    WIFI_PASSWORD,
    WIFI_CONNECT_TIMEOUT_SECONDS,
    SERVER_HOST,
    SERVER_PORT,
    CLIENT_TIMEOUT_SECONDS,
    SERVER_ACCEPT_TIMEOUT_SECONDS,
    MAX_REQUEST_BODY_BYTES,
    STATIC_ROOT,
    TOTAL_RELAYS,
    SIMULATION_MODE,
    ACTIVE_LOW,
    RELAY_GPIO_PINS,
    SCHEDULER_CONFIG_FILE,
    SCHEDULER_DEFAULT_ENABLED,
    SCHEDULER_DEFAULT_INTERVAL_SECONDS,
    SCHEDULER_MIN_INTERVAL_SECONDS,
    SCHEDULER_MAX_INTERVAL_SECONDS,
    DEFAULT_UTC_OFFSET_MINUTES,
    NTP_SYNC_ENABLED,
    NTP_HOST,
    MIN_VALID_YEAR
)

from application_config import APPLICATIONS
from relay_driver import create_relay_driver
from scheduler_store import SchedulerStore
from time_service import TimeService
from scheduler import PicoScheduler
from http_server import HttpServer


def connect_wifi():
    wlan = network.WLAN(network.WLAN.IF_STA)
    wlan.active(True)

    if wlan.isconnected():
        return wlan

    print("Connecting to Wi-Fi:", WIFI_SSID)
    wlan.connect(WIFI_SSID, WIFI_PASSWORD)

    started_at = time.ticks_ms()
    timeout_ms = WIFI_CONNECT_TIMEOUT_SECONDS * 1000

    while not wlan.isconnected():
        elapsed = time.ticks_diff(
            time.ticks_ms(),
            started_at
        )

        if elapsed >= timeout_ms:
            wlan.active(False)
            raise RuntimeError("Wi-Fi connection timed out")

        time.sleep_ms(250)

    return wlan


def print_memory(label):
    gc.collect()

    try:
        print(
            "{}: allocated={} KB, free={} KB".format(
                label,
                gc.mem_alloc() // 1024,
                gc.mem_free() // 1024
            )
        )
    except AttributeError:
        pass


def main():
    gc.collect()
    print_memory("Startup")

    relay_driver = create_relay_driver(
        total_relays=TOTAL_RELAYS,
        simulation_mode=SIMULATION_MODE,
        gpio_pins=RELAY_GPIO_PINS,
        active_low=ACTIVE_LOW
    )

    relay_driver.all_off()

    wlan = connect_wifi()
    ip_address = wlan.ifconfig()[0]

    time_service = TimeService(
        utc_offset_minutes=DEFAULT_UTC_OFFSET_MINUTES,
        minimum_valid_year=MIN_VALID_YEAR,
        ntp_host=NTP_HOST
    )

    if NTP_SYNC_ENABLED:
        time_service.synchronize_ntp()

    scheduler = PicoScheduler(
        relay_driver=relay_driver,
        time_service=time_service,
        store=SchedulerStore(SCHEDULER_CONFIG_FILE),
        applications=APPLICATIONS,
        default_enabled=SCHEDULER_DEFAULT_ENABLED,
        default_interval_seconds=
            SCHEDULER_DEFAULT_INTERVAL_SECONDS,
        min_interval_seconds=
            SCHEDULER_MIN_INTERVAL_SECONDS,
        max_interval_seconds=
            SCHEDULER_MAX_INTERVAL_SECONDS
    )

    # Apply the current schedule immediately after startup.
    scheduler.run_cycle(force=True)

    print()
    print("Wi-Fi connected")
    print("IP address:", ip_address)
    print("Controller time:", time_service.to_dict())
    print("Open in browser:")
    print("http://{}/".format(ip_address))
    print()

    print_memory("Before HTTP server")

    server = HttpServer(
        relay_driver=relay_driver,
        scheduler=scheduler,
        time_service=time_service,
        host=SERVER_HOST,
        port=SERVER_PORT,
        static_root=STATIC_ROOT,
        client_timeout_seconds=CLIENT_TIMEOUT_SECONDS,
        accept_timeout_seconds=
            SERVER_ACCEPT_TIMEOUT_SECONDS,
        max_request_body_bytes=MAX_REQUEST_BODY_BYTES
    )

    server.run()


try:
    main()

except KeyboardInterrupt:
    print("Application stopped")

except Exception as error:
    print("Fatal application error:", error)
    raise
