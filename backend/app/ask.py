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
last_call, call_lock, answers = 0.0, threading.Lock(), OrderedDict()


def failed(url: str, why: object) -> None:
    """Which service and why, never what was looked for."""
    logger.warning("%s did not answer: %s", urllib.parse.urlsplit(url).netloc, why)


def ask(url: str, keep: bool = True):
    """One polite request at a time, remembered. None if the service does not answer."""
    global last_call
    with call_lock:
        if url in answers:
            answers.move_to_end(url)
            return answers[url]
        for attempt in range(2):
            time.sleep(max(0.0, last_call + (0.4 if attempt == 0 else 1.2) - time.monotonic()))
            last_call = time.monotonic()
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": AGENT}), timeout=6) as r:
                    answer = json.load(r)
                if keep:
                    answers[url] = answer
                if len(answers) > 3000:
                    answers.popitem(last=False)
                return answer
            except urllib.error.HTTPError as e:
                failed(url, f"HTTP {e.code}")
                if e.code not in (429, 503):
                    return None
            except (OSError, ValueError) as e:
                failed(url, getattr(e, "reason", None) or type(e).__name__)
                return None
        return None
