"""Retry read-only observations and checkpoint public Devnet verification state."""
import asyncio
import json
import os
import time
from urllib.error import HTTPError, URLError
from pathlib import Path

TRANSIENT = {429, 502, 503, 504}


class ObservationTimeout(TimeoutError):
    """An operation may still be pending. Resume observations without resubmitting."""


async def observe(read, ready, *, seconds=90, interval=1):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        try:
            result = await read()
        except HTTPError as error:
            if error.code not in TRANSIENT:
                raise
        except (ConnectionError, TimeoutError, URLError):
            pass
        else:
            status = result.get("status", 200)
            if status not in TRANSIENT:
                if status >= 400:
                    raise RuntimeError(f"Observation rejected (HTTP {status})")
                if ready(result):
                    return result
        await asyncio.sleep(interval)
    raise ObservationTimeout("Observation still pending. Keep the same app and browser session.")


class PublicJournal:
    """Save only explicitly supplied public observations. Never store browser credentials."""

    def __init__(self, path):
        self.path = Path(path)
        self.data = json.loads(self.path.read_text()) if self.path.exists() else {}

    def set(self, key, value):
        self.data[key] = value
        temp = self.path.with_suffix(".tmp")
        temp.write_text(json.dumps(self.data, indent=2) + "\n")
        os.replace(temp, self.path)
