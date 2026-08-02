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
    MAX_REQUEST_BODY_BYTES,
    STATIC_ROOT,
    TOTAL_RELAYS,
    SIMULATION_MODE,
    ACTIVE_LOW,
    RELAY_GPIO_PINS
)

from relay_driver import create_relay_driver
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


def main():
    gc.collect()

    relay_driver = create_relay_driver(
        total_relays=TOTAL_RELAYS,
        simulation_mode=SIMULATION_MODE,
        gpio_pins=RELAY_GPIO_PINS,
        active_low=ACTIVE_LOW
    )

    relay_driver.all_off()

    wlan = connect_wifi()
    ip_address = wlan.ifconfig()[0]

    print()
    print("Wi-Fi connected")
    print("IP address:", ip_address)
    print("Open in browser:")
    print("http://{}/".format(ip_address))
    print()

    server = HttpServer(
        relay_driver=relay_driver,
        host=SERVER_HOST,
        port=SERVER_PORT,
        static_root=STATIC_ROOT,
        client_timeout_seconds=CLIENT_TIMEOUT_SECONDS,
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
