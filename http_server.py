import gc
import os
import socket

try:
    import ujson as json
except ImportError:
    import json


HTTP_STATUS_TEXT = {
    200: "OK",
    400: "Bad Request",
    404: "Not Found",
    405: "Method Not Allowed",
    413: "Payload Too Large",
    500: "Internal Server Error"
}

CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml"
}


class HttpError(Exception):
    def __init__(self, status_code, message):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


class HttpServer:
    def __init__(
        self,
        relay_driver,
        scheduler,
        time_service,
        host="0.0.0.0",
        port=80,
        static_root="/www",
        client_timeout_seconds=5,
        accept_timeout_seconds=1,
        max_request_body_bytes=4096
    ):
        self.relay_driver = relay_driver
        self.scheduler = scheduler
        self.time_service = time_service
        self.host = host
        self.port = port
        self.static_root = static_root.rstrip("/")
        self.client_timeout_seconds = client_timeout_seconds
        self.accept_timeout_seconds = accept_timeout_seconds
        self.max_request_body_bytes = max_request_body_bytes
        self._request_count = 0

    def run(self):
        address = socket.getaddrinfo(
            self.host,
            self.port,
            0,
            socket.SOCK_STREAM
        )[0][-1]

        server_socket = socket.socket()
        server_socket.setsockopt(
            socket.SOL_SOCKET,
            socket.SO_REUSEADDR,
            1
        )
        server_socket.bind(address)
        server_socket.listen(8)
        server_socket.settimeout(
            self.accept_timeout_seconds
        )

        print(
            "HTTP server listening on {}:{}".format(
                self.host,
                self.port
            )
        )

        while True:
            client_socket = None

            try:
                client_socket, remote_address = (
                    server_socket.accept()
                )
                client_socket.settimeout(
                    self.client_timeout_seconds
                )
                self._handle_client(
                    client_socket,
                    remote_address
                )

            except OSError:
                # Normal accept timeout. It gives the cooperative scheduler
                # regular execution opportunities without asyncio/threads.
                pass

            except Exception as error:
                print("Unexpected server error:", error)

                if client_socket is not None:
                    try:
                        self._send_json(
                            client_socket,
                            500,
                            {"error": "Internal server error"}
                        )
                    except Exception:
                        pass

            finally:
                if client_socket is not None:
                    try:
                        client_socket.close()
                    except Exception:
                        pass

                scheduler_result = self.scheduler.run_if_due()

                if (
                    scheduler_result and
                    scheduler_result.get("changedRelays")
                ):
                    print(
                        "Scheduler changed relays:",
                        scheduler_result["changedRelays"]
                    )

                self._request_count += 1

                if self._request_count % 10 == 0:
                    gc.collect()

    def _handle_client(self, client_socket, remote_address):
        try:
            request = self._read_request(client_socket)

            print(
                "{} {} from {}".format(
                    request["method"],
                    request["path"],
                    remote_address
                )
            )

            self._route_request(client_socket, request)

        except HttpError as error:
            self._send_json(
                client_socket,
                error.status_code,
                {"error": error.message}
            )

        except ValueError as error:
            self._send_json(
                client_socket,
                400,
                {"error": str(error)}
            )

    def _read_request(self, client_socket):
        request_line_bytes = client_socket.readline()

        if not request_line_bytes:
            raise HttpError(400, "Empty HTTP request")

        try:
            request_line = request_line_bytes.decode(
                "utf-8"
            ).strip()
            parts = request_line.split(" ")

            if len(parts) != 3:
                raise ValueError()

            method = parts[0].upper()
            path = parts[1]
            protocol = parts[2]

        except Exception:
            raise HttpError(400, "Invalid HTTP request line")

        headers = {}

        while True:
            line = client_socket.readline()

            if not line or line in (b"\r\n", b"\n"):
                break

            text = line.decode("utf-8").strip()
            separator_index = text.find(":")

            if separator_index <= 0:
                continue

            name = text[:separator_index].strip().lower()
            value = text[separator_index + 1:].strip()
            headers[name] = value

        content_length = 0

        if "content-length" in headers:
            try:
                content_length = int(headers["content-length"])
            except ValueError:
                raise HttpError(400, "Invalid Content-Length")

        if content_length < 0:
            raise HttpError(400, "Invalid Content-Length")

        if content_length > self.max_request_body_bytes:
            raise HttpError(413, "Request body is too large")

        body = b""

        while len(body) < content_length:
            chunk = client_socket.read(
                content_length - len(body)
            )

            if not chunk:
                break

            body += chunk

        if len(body) != content_length:
            raise HttpError(400, "Incomplete HTTP request body")

        path = path.split("?", 1)[0]

        return {
            "method": method,
            "path": path,
            "protocol": protocol,
            "headers": headers,
            "body": body
        }

    @staticmethod
    def _decode_json(body):
        if not body:
            raise HttpError(400, "Missing JSON request body")

        try:
            value = json.loads(body.decode("utf-8"))
        except Exception:
            raise HttpError(400, "Invalid JSON request body")

        if not isinstance(value, dict):
            raise HttpError(400, "JSON body must be an object")

        return value

    def _route_request(self, client_socket, request):
        method = request["method"]
        path = request["path"]

        if path == "/api/relays":
            if method == "GET":
                self._send_json(
                    client_socket,
                    200,
                    {
                        "total":
                            self.relay_driver.total_relays,
                        "states":
                            self.relay_driver.get_all_states()
                    }
                )
                return

            raise HttpError(405, "Method not allowed")

        if path.startswith("/api/relays/"):
            relay_number = self._parse_relay_number(path)

            if method == "GET":
                self._send_json(
                    client_socket,
                    200,
                    {
                        "number": relay_number,
                        "state":
                            self.relay_driver.get_state(
                                relay_number
                            )
                    }
                )
                return

            if method == "PUT":
                value = self._decode_json(request["body"])

                if "state" not in value:
                    raise HttpError(
                        400,
                        "Missing state property"
                    )

                state = value["state"]

                if type(state) is not bool:
                    raise HttpError(
                        400,
                        "state must be true or false"
                    )

                actual = self.relay_driver.set_state(
                    relay_number,
                    state
                )

                self._send_json(
                    client_socket,
                    200,
                    {
                        "number": relay_number,
                        "state": actual
                    }
                )
                return

            raise HttpError(405, "Method not allowed")

        if path == "/api/scheduler":
            if method == "GET":
                self._send_json(
                    client_socket,
                    200,
                    self.scheduler.get_config()
                )
                return

            if method == "PUT":
                result = self.scheduler.update_global(
                    self._decode_json(request["body"])
                )
                self._send_json(
                    client_socket,
                    200,
                    result
                )
                return

            raise HttpError(405, "Method not allowed")

        if path == "/api/scheduler/run":
            if method != "POST":
                raise HttpError(405, "Method not allowed")

            self._send_json(
                client_socket,
                200,
                self.scheduler.run_cycle(force=True)
            )
            return

        set_prefix = "/api/scheduler/sets/"

        if path.startswith(set_prefix):
            remainder = path[len(set_prefix):]
            parts = remainder.split("/")

            if len(parts) != 2 or not parts[0] or not parts[1]:
                raise HttpError(
                    404,
                    "Scheduler set resource not found"
                )

            application_id = parts[0]
            set_id = parts[1]

            if method == "GET":
                result = self.scheduler.get_set(
                    application_id,
                    set_id
                )
                self._send_json(
                    client_socket,
                    200,
                    result
                )
                return

            if method == "PUT":
                result = self.scheduler.update_set(
                    application_id,
                    set_id,
                    self._decode_json(request["body"])
                )
                self._send_json(
                    client_socket,
                    200,
                    result
                )
                return

            raise HttpError(405, "Method not allowed")

        if path == "/api/time":
            if method == "GET":
                self._send_json(
                    client_socket,
                    200,
                    self.time_service.to_dict()
                )
                return

            if method == "PUT":
                value = self._decode_json(request["body"])

                if "dateTime" not in value:
                    raise HttpError(
                        400,
                        "Missing dateTime property"
                    )

                utc_offset = value.get(
                    "utcOffsetMinutes",
                    self.time_service.utc_offset_minutes
                )

                self.time_service.set_from_iso_local(
                    value["dateTime"],
                    utc_offset
                )

                self.scheduler.update_global(
                    {
                        "utcOffsetMinutes": utc_offset
                    }
                )

                self._send_json(
                    client_socket,
                    200,
                    self.time_service.to_dict()
                )
                return

            raise HttpError(405, "Method not allowed")

        if method == "GET":
            self._handle_static_file(
                client_socket,
                path
            )
            return

        raise HttpError(405, "Method not allowed")

    @staticmethod
    def _parse_relay_number(path):
        prefix = "/api/relays/"
        text = path[len(prefix):]

        if not text or "/" in text:
            raise HttpError(404, "Relay resource not found")

        try:
            return int(text)
        except ValueError:
            raise HttpError(400, "Invalid relay number")

    def _handle_static_file(self, client_socket, request_path):
        if request_path == "/":
            request_path = "/index.html"

        if ".." in request_path:
            raise HttpError(400, "Invalid file path")

        relative_path = request_path.lstrip("/") or "index.html"
        file_path = self.static_root + "/" + relative_path

        try:
            file_size = os.stat(file_path)[6]
        except OSError:
            raise HttpError(404, "File not found")

        self._send_headers(
            client_socket,
            200,
            self._get_content_type(file_path),
            file_size
        )

        with open(file_path, "rb") as file:
            while True:
                chunk = file.read(512)

                if not chunk:
                    break

                self._write_all(client_socket, chunk)

    def _send_json(self, client_socket, status_code, body):
        payload = json.dumps(body).encode("utf-8")

        self._send_headers(
            client_socket,
            status_code,
            "application/json; charset=utf-8",
            len(payload)
        )

        self._write_all(client_socket, payload)

    def _send_headers(
        self,
        client_socket,
        status_code,
        content_type,
        content_length
    ):
        status_text = HTTP_STATUS_TEXT.get(
            status_code,
            "Unknown"
        )

        headers = (
            "HTTP/1.1 {} {}\r\n"
            "Content-Type: {}\r\n"
            "Content-Length: {}\r\n"
            "Cache-Control: no-store\r\n"
            "Connection: close\r\n"
            "\r\n"
        ).format(
            status_code,
            status_text,
            content_type,
            content_length
        )

        self._write_all(
            client_socket,
            headers.encode("utf-8")
        )

    @staticmethod
    def _write_all(client_socket, data):
        total_written = 0

        while total_written < len(data):
            written = client_socket.write(
                data[total_written:]
            )

            if written is None:
                return

            if written <= 0:
                raise OSError("Socket write failed")

            total_written += written

    @staticmethod
    def _get_content_type(file_path):
        lower_path = file_path.lower()

        for extension, content_type in CONTENT_TYPES.items():
            if lower_path.endswith(extension):
                return content_type

        return "application/octet-stream"
