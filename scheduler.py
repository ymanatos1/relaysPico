import time


class PicoScheduler:
    WEEK_MINUTES = 7 * 24 * 60

    def __init__(
        self,
        relay_driver,
        time_service,
        store,
        applications,
        default_enabled=True,
        default_interval_seconds=30,
        min_interval_seconds=5,
        max_interval_seconds=3600
    ):
        self.relay_driver = relay_driver
        self.time_service = time_service
        self.store = store

        self.min_interval_seconds = min_interval_seconds
        self.max_interval_seconds = max_interval_seconds

        self._last_run_ms = None
        self._last_result = None

        self.config = self._build_defaults(
            applications,
            default_enabled,
            default_interval_seconds
        )

        loaded = self.store.load()

        if loaded is not None:
            try:
                self._merge_loaded_config(loaded)
            except Exception as error:
                print(
                    "Using scheduler defaults because stored config is invalid:",
                    error
                )

        self._validate_full_config(self.config)
        self.store.save(self.config)

        self.time_service.set_utc_offset_minutes(
            self.config["utcOffsetMinutes"]
        )

    @staticmethod
    def _copy_list(values):
        return [value for value in values]

    def _build_defaults(
        self,
        applications,
        enabled,
        interval_seconds
    ):
        sets = []

        for application in applications:
            for item in application["sets"]:
                schedule = item["scheduler"]

                sets.append(
                    {
                        "applicationId": application["id"],
                        "applicationName": application["name"],
                        "setId": item["id"],
                        "setName": item["name"],
                        "enabled": item["enabled"],
                        "relayNumbers": self._copy_list(
                            item["relayNumbers"]
                        ),
                        "days": self._copy_list(schedule["days"]),
                        "startTime": schedule["startTime"],
                        "durationMinutes": schedule[
                            "durationMinutes"
                        ]
                    }
                )

        return {
            "enabled": enabled,
            "intervalSeconds": interval_seconds,
            "utcOffsetMinutes":
                self.time_service.utc_offset_minutes,
            "sets": sets
        }

    def _merge_loaded_config(self, loaded):
        if "enabled" in loaded:
            self.config["enabled"] = loaded["enabled"]

        if "intervalSeconds" in loaded:
            self.config["intervalSeconds"] = loaded[
                "intervalSeconds"
            ]

        if "utcOffsetMinutes" in loaded:
            self.config["utcOffsetMinutes"] = loaded[
                "utcOffsetMinutes"
            ]

        loaded_sets = {}

        for item in loaded.get("sets", []):
            key = (
                item.get("applicationId"),
                item.get("setId")
            )
            loaded_sets[key] = item

        for target in self.config["sets"]:
            key = (
                target["applicationId"],
                target["setId"]
            )
            source = loaded_sets.get(key)

            if source is None:
                continue

            for name in (
                "enabled",
                "days",
                "startTime",
                "durationMinutes"
            ):
                if name in source:
                    target[name] = source[name]

    @staticmethod
    def _validate_time_text(value):
        if not isinstance(value, str) or len(value) != 5:
            raise ValueError("startTime must use HH:mm")

        if value[2] != ":":
            raise ValueError("startTime must use HH:mm")

        try:
            hour = int(value[:2])
            minute = int(value[3:])
        except ValueError:
            raise ValueError("startTime must use HH:mm")

        if hour < 0 or hour > 23 or minute < 0 or minute > 59:
            raise ValueError("startTime must use a valid 24-hour time")

    def _validate_set(self, item):
        if type(item.get("enabled")) is not bool:
            raise ValueError("Set enabled must be true or false")

        days = item.get("days")

        if not isinstance(days, list):
            raise ValueError("days must be an array")

        seen = set()

        for day in days:
            if not isinstance(day, int) or day < 0 or day > 6:
                raise ValueError("Each day must be between 0 and 6")

            if day in seen:
                raise ValueError("days cannot contain duplicates")

            seen.add(day)

        self._validate_time_text(item.get("startTime"))

        duration = item.get("durationMinutes")

        if (
            not isinstance(duration, int) or
            duration < 1 or
            duration > self.WEEK_MINUTES
        ):
            raise ValueError(
                "durationMinutes must be between 1 and 10080"
            )

    def _validate_full_config(self, value):
        if type(value.get("enabled")) is not bool:
            raise ValueError("Scheduler enabled must be true or false")

        interval = value.get("intervalSeconds")

        if (
            not isinstance(interval, int) or
            interval < self.min_interval_seconds or
            interval > self.max_interval_seconds
        ):
            raise ValueError(
                "intervalSeconds must be between {} and {}".format(
                    self.min_interval_seconds,
                    self.max_interval_seconds
                )
            )

        utc_offset = value.get("utcOffsetMinutes")

        if (
            not isinstance(utc_offset, int) or
            utc_offset < -840 or
            utc_offset > 840
        ):
            raise ValueError(
                "utcOffsetMinutes must be between -840 and 840"
            )

        if not isinstance(value.get("sets"), list):
            raise ValueError("sets must be an array")

        used_relays = set()

        for item in value["sets"]:
            self._validate_set(item)

            for relay_number in item["relayNumbers"]:
                if relay_number in used_relays:
                    raise ValueError(
                        "A relay cannot belong to multiple sets"
                    )
                used_relays.add(relay_number)

    @staticmethod
    def _start_minutes(value):
        return (int(value[:2]) * 60) + int(value[3:])

    def should_set_be_on(self, item, now_tuple=None):
        if (
            not self.config["enabled"] or
            not item["enabled"] or
            len(item["days"]) == 0
        ):
            return False

        if now_tuple is None:
            now_tuple = self.time_service.get_local_time_tuple()

        # MicroPython weekday: Monday=0. API/config weekday: Sunday=0.
        js_weekday = (now_tuple[6] + 1) % 7
        current_week_minute = (
            js_weekday * 1440 +
            now_tuple[3] * 60 +
            now_tuple[4]
        )

        start_minute = self._start_minutes(item["startTime"])
        duration = item["durationMinutes"]

        for day in item["days"]:
            scheduled_start = (day * 1440) + start_minute
            elapsed = (
                current_week_minute - scheduled_start
            ) % self.WEEK_MINUTES

            if elapsed < duration:
                return True

        return False

    def run_cycle(self, force=False):
        if not self.time_service.is_valid():
            result = {
                "executed": False,
                "reason": "Controller time is not valid",
                "changedRelays": []
            }
            self._last_result = result
            return result

        changed = []
        now_tuple = self.time_service.get_local_time_tuple()

        for item in self.config["sets"]:
            target_state = self.should_set_be_on(
                item,
                now_tuple
            )

            for relay_number in item["relayNumbers"]:
                if (
                    self.relay_driver.get_state(relay_number) !=
                    target_state
                ):
                    self.relay_driver.set_state(
                        relay_number,
                        target_state
                    )
                    changed.append(relay_number)

        self._last_run_ms = time.ticks_ms()

        result = {
            "executed": True,
            "reason": None,
            "changedRelays": changed,
            "dateTime": self.time_service.get_iso_local()
        }

        self._last_result = result
        return result

    def run_if_due(self):
        if not self.config["enabled"]:
            return None

        now_ms = time.ticks_ms()

        if self._last_run_ms is None:
            return self.run_cycle()

        interval_ms = self.config["intervalSeconds"] * 1000

        if (
            time.ticks_diff(now_ms, self._last_run_ms) >=
            interval_ms
        ):
            return self.run_cycle()

        return None

    def _find_set(self, application_id, set_id):
        for item in self.config["sets"]:
            if (
                item["applicationId"] == application_id and
                item["setId"] == set_id
            ):
                return item

        raise ValueError("Scheduler set not found")

    def get_config(self):
        sets = []

        for item in self.config["sets"]:
            copy = dict(item)
            copy["days"] = self._copy_list(item["days"])
            copy["relayNumbers"] = self._copy_list(
                item["relayNumbers"]
            )
            copy["scheduledState"] = (
                self.should_set_be_on(item)
                if self.time_service.is_valid()
                else False
            )
            sets.append(copy)

        return {
            "enabled": self.config["enabled"],
            "intervalSeconds": self.config["intervalSeconds"],
            "utcOffsetMinutes": self.config[
                "utcOffsetMinutes"
            ],
            "timeSynchronized":
                self.time_service.is_synchronized(),
            "timeValid": self.time_service.is_valid(),
            "dateTime": (
                self.time_service.get_iso_local()
                if self.time_service.is_valid()
                else None
            ),
            "lastResult": self._last_result,
            "sets": sets
        }

    def update_global(self, value):
        if not isinstance(value, dict):
            raise ValueError("JSON body must be an object")

        changed = False

        if "enabled" in value:
            if type(value["enabled"]) is not bool:
                raise ValueError("enabled must be true or false")
            self.config["enabled"] = value["enabled"]
            changed = True

        if "intervalSeconds" in value:
            interval = value["intervalSeconds"]

            if (
                not isinstance(interval, int) or
                interval < self.min_interval_seconds or
                interval > self.max_interval_seconds
            ):
                raise ValueError(
                    "intervalSeconds must be between {} and {}".format(
                        self.min_interval_seconds,
                        self.max_interval_seconds
                    )
                )

            self.config["intervalSeconds"] = interval
            changed = True

        if "utcOffsetMinutes" in value:
            self.time_service.set_utc_offset_minutes(
                value["utcOffsetMinutes"]
            )
            self.config["utcOffsetMinutes"] = value[
                "utcOffsetMinutes"
            ]
            changed = True

        if not changed:
            raise ValueError(
                "Provide enabled, intervalSeconds, or utcOffsetMinutes"
            )

        self.store.save(self.config)

        # Stopping leaves current relay states unchanged.
        if self.config["enabled"]:
            self.run_cycle(force=True)

        return self.get_config()

    def update_set(
        self,
        application_id,
        set_id,
        value
    ):
        if not isinstance(value, dict):
            raise ValueError("JSON body must be an object")

        target = self._find_set(application_id, set_id)

        updated = dict(target)
        updated["days"] = self._copy_list(target["days"])

        for name in (
            "enabled",
            "days",
            "startTime",
            "durationMinutes"
        ):
            if name in value:
                updated[name] = value[name]

        self._validate_set(updated)

        target["enabled"] = updated["enabled"]
        target["days"] = self._copy_list(updated["days"])
        target["startTime"] = updated["startTime"]
        target["durationMinutes"] = updated[
            "durationMinutes"
        ]

        self.store.save(self.config)

        # A disabled set has a clear safety meaning: all its relays OFF.
        self.run_cycle(force=True)

        return self.get_set(application_id, set_id)

    def get_set(self, application_id, set_id):
        item = self._find_set(application_id, set_id)
        result = dict(item)
        result["days"] = self._copy_list(item["days"])
        result["relayNumbers"] = self._copy_list(
            item["relayNumbers"]
        )
        result["scheduledState"] = (
            self.should_set_be_on(item)
            if self.time_service.is_valid()
            else False
        )
        return result
