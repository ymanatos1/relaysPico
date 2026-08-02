try:
    from machine import Pin
except ImportError:
    Pin = None


class RelayDriverBase:
    def __init__(self, total_relays):
        if not isinstance(total_relays, int) or total_relays <= 0:
            raise ValueError("total_relays must be a positive integer")

        self.total_relays = total_relays
        self._states = [False] * total_relays

    def _validate_relay_number(self, relay_number):
        if not isinstance(relay_number, int):
            raise ValueError("Relay number must be an integer")

        if relay_number < 0 or relay_number >= self.total_relays:
            raise ValueError(
                "Relay number must be between 0 and {}".format(
                    self.total_relays - 1
                )
            )

    @staticmethod
    def _validate_state(state):
        if type(state) is not bool:
            raise ValueError("Relay state must be true or false")

    def set_state(self, relay_number, state):
        raise NotImplementedError()

    def get_state(self, relay_number):
        self._validate_relay_number(relay_number)
        return self._states[relay_number]

    def get_all_states(self):
        return self._states[:]

    def all_off(self):
        for relay_number in range(self.total_relays):
            self.set_state(relay_number, False)


class SimulatedRelayDriver(RelayDriverBase):
    def set_state(self, relay_number, state):
        self._validate_relay_number(relay_number)
        self._validate_state(state)

        self._states[relay_number] = state
        print(
            "SIMULATED relay {} -> {}".format(
                relay_number,
                "ON" if state else "OFF"
            )
        )
        return state


class GpioRelayDriver(RelayDriverBase):
    def __init__(self, gpio_pins, active_low=True):
        if Pin is None:
            raise RuntimeError("machine.Pin is not available")

        if not gpio_pins:
            raise ValueError("gpio_pins cannot be empty")

        super().__init__(len(gpio_pins))

        self.active_low = active_low
        self._pins = []

        off_level = self._state_to_gpio_level(False)

        for gpio_number in gpio_pins:
            pin = Pin(gpio_number, Pin.OUT)
            pin.value(off_level)
            self._pins.append(pin)

    def _state_to_gpio_level(self, state):
        if self.active_low:
            return 0 if state else 1
        return 1 if state else 0

    def set_state(self, relay_number, state):
        self._validate_relay_number(relay_number)
        self._validate_state(state)

        self._pins[relay_number].value(
            self._state_to_gpio_level(state)
        )
        self._states[relay_number] = state
        return state


def create_relay_driver(
    total_relays,
    simulation_mode,
    gpio_pins,
    active_low
):
    if simulation_mode:
        return SimulatedRelayDriver(total_relays)

    selected_pins = gpio_pins[:total_relays]

    if len(selected_pins) != total_relays:
        raise ValueError("Not enough GPIO pins")

    return GpioRelayDriver(
        gpio_pins=selected_pins,
        active_low=active_low
    )
