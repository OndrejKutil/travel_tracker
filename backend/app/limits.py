"""What one visitor may ask of the server: how much at once, and how often."""

import time
from collections import deque

from fastapi import Depends, HTTPException

from .auth import signed_in

BODY = 1_000_000


class BodyLimit:
    """Refuses large requests before anything reads them, also when they do not say how large they are."""

    def __init__(self, app, most: int = BODY):
        self.app, self.most = app, most

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] in ("GET", "HEAD", "OPTIONS"):
            return await self.app(scope, receive, send)
        said = dict(scope["headers"]).get(b"content-length", b"0")
        if not said.isdigit() or int(said) > self.most:
            return await self.refuse(send)
        parts, size, more = [], 0, True
        while more:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            parts.append(message.get("body", b""))
            size += len(parts[-1])
            more = message.get("more_body", False)
            if size > self.most:
                return await self.refuse(send)
        whole = [{"type": "http.request", "body": b"".join(parts), "more_body": False}]

        async def again():
            return whole.pop() if whole else await receive()

        await self.app(scope, again, send)

    async def refuse(self, send):
        await send({"type": "http.response.start", "status": 413, "headers": [(b"content-type", b"application/json"), (b"connection", b"close")]})
        await send({"type": "http.response.body", "body": b'{"detail":"Too large"}'})


class Pace:
    """At most so many requests a minute for each account."""

    def __init__(self, most: int):
        self.most, self.times = most, {}

    async def __call__(self, who: str = Depends(signed_in)) -> str:
        now = time.monotonic()
        if len(self.times) > 5000:
            self.times = {k: v for k, v in self.times.items() if v[-1] > now - 60}
        mine = self.times.setdefault(who, deque())
        while mine and mine[0] < now - 60:
            mine.popleft()
        if len(mine) >= self.most:
            raise HTTPException(429, "Too many requests. Wait a minute.")
        mine.append(now)
        return who
