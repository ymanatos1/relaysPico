import time

try:
    import ntptime
except ImportError:
    ntptime = None

try:
    from machine import RTC
except ImportError:
    RTC = None


class TimeService:
    def __init__(
        self,
        utc_offset_minutes=0,
        minimum_valid_year=2024,
        ntp_host="pool.ntp.org"
    ):
        self.utc_offset_minutes = utc_offset_minutes
        self.minimum_valid_year = minimum_valid_year
        self.ntp_host = ntp_host
        self._synchronized = False

    def is_valid(self):
        try:
            return time.localtime()[0] >= self.minimum_valid_year
        except Exception:
            return False

    def is_synchronized(self):
        return self._synchronized and self.is_valid()

    def synchronize_ntp(self):
        if ntptime is None:
            return False

        try:
            ntptime.host = self.ntp_host
            ntptime.settime()
            self._synchronized = self.is_valid()
            print("NTP synchronization:", self._synchronized)
            return self._synchronized

        except Exception as error:
            print("NTP synchronization failed:", error)
            self._synchronized = False
            return False

    def set_utc_offset_minutes(self, value):
        if not isinstance(value, int):
            raise ValueError("utcOffsetMinutes must be an integer")

        if value < -840 or value > 840:
            raise ValueError(
                "utcOffsetMinutes must be between -840 and 840"
            )

        self.utc_offset_minutes = value

    def get_local_time_tuple(self):
        utc_epoch = time.time()
        local_epoch = utc_epoch + (self.utc_offset_minutes * 60)
        return time.localtime(local_epoch)

    def get_iso_local(self):
        current = self.get_local_time_tuple()

        return (
            "{:04d}-{:02d}-{:02d}T{:02d}:{:02d}:{:02d}"
        ).format(
            current[0],
            current[1],
            current[2],
            current[3],
            current[4],
            current[5]
        )

    def set_from_iso_local(
        self,
        iso_local,
        utc_offset_minutes
    ):
        if RTC is None:
            raise RuntimeError("machine.RTC is not available")

        if not isinstance(iso_local, str) or len(iso_local) < 16:
            raise ValueError("dateTime must use YYYY-MM-DDTHH:mm[:ss]")

        try:
            date_text, time_text = iso_local.split("T", 1)
            year, month, day = [
                int(value) for value in date_text.split("-")
            ]

            time_parts = [
                int(value) for value in time_text.split(":")
            ]

            hour = time_parts[0]
            minute = time_parts[1]
            second = time_parts[2] if len(time_parts) > 2 else 0

        except Exception:
            raise ValueError("Invalid dateTime")

        self.set_utc_offset_minutes(utc_offset_minutes)

        # Browser sends local time. Convert it to UTC before setting RTC.
        local_epoch = time.mktime(
            (year, month, day, hour, minute, second, 0, 0)
        )
        utc_epoch = local_epoch - (self.utc_offset_minutes * 60)
        utc = time.localtime(utc_epoch)

        # machine.RTC datetime:
        # (year, month, day, weekday, hours, minutes, seconds, subseconds)
        RTC().datetime(
            (
                utc[0],
                utc[1],
                utc[2],
                utc[6],
                utc[3],
                utc[4],
                utc[5],
                0
            )
        )

        self._synchronized = self.is_valid()

    def to_dict(self):
        return {
            "dateTime": self.get_iso_local(),
            "utcOffsetMinutes": self.utc_offset_minutes,
            "synchronized": self.is_synchronized(),
            "valid": self.is_valid()
        }
