"""Asks the free map and weather services politely: one request at a time, and remembers the answers."""

import json
import logging
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import OrderedDict

logger = logging.getLogger("travel")
AGENT = "travel-tracker/1.0 (+https://github.com/OndrejKutil/travel_tracker)"
KEEP_BYTES, QUEUE, PATIENCE = 30_000_000, 6, 8.0
last_call, call_lock = 0.0, threading.Lock()
queue = threading.BoundedSemaphore(QUEUE)   # the rest of the server must not wait behind a slow service


class Answers:
    """What the services said, as they sent it. The oldest go first once it takes too much room."""

    def __init__(self, room: int):
        self.room, self.size, self.lock, self.kept = room, 0, threading.Lock(), OrderedDict()

    def get(self, url: str) -> bytes | None:
        with self.lock:
            if url in self.kept:
                self.kept.move_to_end(url)
            return self.kept.get(url)

    def put(self, url: str, body: bytes) -> None:
        with self.lock:
            self.size += len(body) - len(self.kept.pop(url, b""))
            self.kept[url] = body
            while self.size > self.room:
                self.size -= len(self.kept.popitem(last=False)[1])


answers = Answers(KEEP_BYTES)


def failed(url: str, why: object) -> None:
    """Which service and why, never what was looked for."""
    logger.warning("%s did not answer: %s", urllib.parse.urlsplit(url).netloc, why)


def fetch(url: str) -> bytes:
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": AGENT}), timeout=6) as r:
        return r.read()


def ask(url: str, keep: bool = True):
    """One polite request at a time, remembered. None if the service does not answer or too many are waiting."""
    global last_call
    if (body := answers.get(url)) is not None:
        return json.loads(body)
    if not queue.acquire(blocking=False):
        return None
    try:
        if not call_lock.acquire(timeout=PATIENCE):
            return None
        try:
            if (body := answers.get(url)) is not None:   # someone asked the same while this one waited
                return json.loads(body)
            gap = 1.1 if "nominatim" in url else 0.4   # Nominatim allows one request a second
            for attempt in range(2):
                time.sleep(max(0.0, last_call + (gap if attempt == 0 else 1.2) - time.monotonic()))
                last_call = time.monotonic()
                try:
                    body = fetch(url)
                    answer = json.loads(body)
                    if keep:
                        answers.put(url, body)
                    return answer
                except urllib.error.HTTPError as e:
                    failed(url, f"HTTP {e.code}")
                    if e.code not in (429, 503):
                        return None
                except (OSError, ValueError) as e:
                    failed(url, getattr(e, "reason", None) or type(e).__name__)
                    return None
            return None
        finally:
            call_lock.release()
    finally:
        queue.release()
