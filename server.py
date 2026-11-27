"""Calculator web server: serves the UI and evaluates expressions.

Standard library only. Run with ``python server.py`` and open the printed URL.
"""

from __future__ import annotations

import json
import math
import sys
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent

STATIC_FILES = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/index.html": ("index.html", "text/html; charset=utf-8"),
    "/styles.css": ("styles.css", "text/css; charset=utf-8"),
    "/script.js": ("script.js", "text/javascript; charset=utf-8"),
}

API_PATH = "/api/calculate"
MAX_BODY_BYTES = 4096
MAX_MAGNITUDE = 1e15
MAX_SIGNIFICANT_DIGITS = 12


class CalculationError(Exception):
    """Raised when a calculation cannot produce a valid result."""


def _as_number(value: object, label: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise CalculationError(f"{label} must be a number")
    number = float(value)
    if not math.isfinite(number):
        raise CalculationError(f"{label} must be finite")
    return number


def calculate(payload: dict[str, object]) -> float:
    """Evaluate one operation and return a cleaned result."""
    operator = payload.get("operator")
    left = _as_number(payload.get("left"), "Left operand")

    if operator == "percent":
        result = left / 100
    else:
        right = _as_number(payload.get("right"), "Right operand")
        if operator == "+":
            result = left + right
        elif operator == "-":
            result = left - right
        elif operator == "*":
            result = left * right
        elif operator == "/":
            if right == 0:
                raise CalculationError("Cannot divide by zero")
            result = left / right
        else:
            raise CalculationError(f"Unknown operator {operator!r}")

    if not math.isfinite(result):
        raise CalculationError("Result is not a finite number")
    if abs(result) > MAX_MAGNITUDE:
        raise CalculationError("Result is too large")
    return float(f"{result:.{MAX_SIGNIFICANT_DIGITS}g}")


class CalculatorHandler(BaseHTTPRequestHandler):
    server_version = "CalculatorServer/1.0"

    def do_GET(self) -> None:  # noqa: N802 - stdlib naming
        path = urlparse(self.path).path
        if path == "/favicon.ico":
            self.send_response(HTTPStatus.NO_CONTENT)
            self.end_headers()
            return
        entry = STATIC_FILES.get(path)
        if entry is None:
            self._send_json({"error": "Not found"}, HTTPStatus.NOT_FOUND)
            return
        filename, content_type = entry
        try:
            body = (ROOT / filename).read_bytes()
        except OSError:
            self._send_json({"error": "Static file missing"}, HTTPStatus.INTERNAL_SERVER_ERROR)
            return
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self) -> None:  # noqa: N802 - stdlib naming
        if urlparse(self.path).path != API_PATH:
            self._send_json({"error": "Not found"}, HTTPStatus.NOT_FOUND)
            return

        raw_length = self.headers.get("Content-Length") or "0"
        try:
            length = int(raw_length)
        except ValueError:
            self._send_json({"error": "Invalid Content-Length"}, HTTPStatus.BAD_REQUEST)
            return
        if length <= 0 or length > MAX_BODY_BYTES:
            self._send_json({"error": "Invalid request body"}, HTTPStatus.BAD_REQUEST)
            return

        try:
            payload = json.loads(self.rfile.read(length))
        except (json.JSONDecodeError, UnicodeDecodeError):
            self._send_json({"error": "Invalid JSON"}, HTTPStatus.BAD_REQUEST)
            return
        if not isinstance(payload, dict):
            self._send_json({"error": "Expected a JSON object"}, HTTPStatus.BAD_REQUEST)
            return

        try:
            result = calculate(payload)
        except CalculationError as exc:
            self._send_json({"error": str(exc)}, HTTPStatus.BAD_REQUEST)
            return
        self._send_json({"result": result}, HTTPStatus.OK)

    def _send_json(self, payload: dict[str, object], status: HTTPStatus) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format: str, *args: object) -> None:
        print(f"{self.address_string()} - {format % args}")


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    port = 8000
    if args:
        try:
            port = int(args[0])
        except ValueError:
            print(f"Invalid port: {args[0]!r}", file=sys.stderr)
            return 2

    server = ThreadingHTTPServer(("127.0.0.1", port), CalculatorHandler)
    print(f"Calculator running at http://127.0.0.1:{port}  (Ctrl+C to stop)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
