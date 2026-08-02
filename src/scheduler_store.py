import os

try:
    import ujson as json
except ImportError:
    import json


class SchedulerStore:
    def __init__(self, file_path):
        self.file_path = file_path
        self.temp_path = file_path + ".tmp"

    def load(self):
        try:
            with open(self.file_path, "r") as file:
                value = json.load(file)

            if not isinstance(value, dict):
                raise ValueError("Scheduler file must contain an object")

            return value

        except OSError:
            return None

        except Exception as error:
            print("Ignoring invalid scheduler config:", error)
            return None

    def save(self, value):
        with open(self.temp_path, "w") as file:
            json.dump(value, file)
            file.flush()

        try:
            os.remove(self.file_path)
        except OSError:
            pass

        os.rename(self.temp_path, self.file_path)
