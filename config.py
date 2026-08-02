WIFI_SSID = "YOUR_WIFI_NAME"
WIFI_PASSWORD = "YOUR_WIFI_PASSWORD"
WIFI_CONNECT_TIMEOUT_SECONDS = 30

SERVER_HOST = "0.0.0.0"
SERVER_PORT = 80
CLIENT_TIMEOUT_SECONDS = 5
MAX_REQUEST_BODY_BYTES = 1024
STATIC_ROOT = "/www"

MAX_RELAYS = 22
TOTAL_RELAYS = 22

SIMULATION_MODE = True
ACTIVE_LOW = True

# GPIO 0 through GPIO 21.
RELAY_GPIO_PINS = list(range(22))


def validate_config():
    if not isinstance(MAX_RELAYS, int) or MAX_RELAYS <= 0:
        raise ValueError("MAX_RELAYS must be a positive integer")

    if not isinstance(TOTAL_RELAYS, int) or TOTAL_RELAYS <= 0:
        raise ValueError("TOTAL_RELAYS must be a positive integer")

    if TOTAL_RELAYS > MAX_RELAYS:
        raise ValueError("TOTAL_RELAYS cannot exceed MAX_RELAYS")

    if len(RELAY_GPIO_PINS) < TOTAL_RELAYS:
        raise ValueError("Not enough GPIO pins for TOTAL_RELAYS")

    selected_pins = RELAY_GPIO_PINS[:TOTAL_RELAYS]

    if len(set(selected_pins)) != len(selected_pins):
        raise ValueError("Duplicate GPIO numbers are not allowed")


validate_config()
