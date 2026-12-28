"""Who is asking. Supabase itself says whether a token is good; answers are kept for a few minutes."""

from __future__ import annotations

import base64
import hashlib
import json
import logging
import time

import httpx
from fastapi import HTTPException, Request
from mcp.server.auth.provider import AccessToken

logger = logging.getLogger("travel")
KEEP_SECONDS = 180
REFUSED_SECONDS = 30


class Unreachable(Exception):
    """Supabase did not say whether the token is good, so it is neither accepted nor refused."""


def claims_of(token: str) -> dict:
    """The JWT payload, unverified: only good for refusing early, or after Supabase accepted the token."""
    try:
        payload = token.split(".")[1]
        claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
        return claims if isinstance(claims, dict) else {}
    except (IndexError, ValueError):
        return {}


class Verifier:
    """The MCP SDK's TokenVerifier, also used for the page's own requests."""

    def __init__(self, supabase_url: str, key: str, transport: httpx.AsyncBaseTransport | None = None):
        self.url, self.key, self.transport = supabase_url, key, transport
        self.known: dict[str, tuple[float, AccessToken]] = {}
        self.refused: dict[str, float] = {}

    async def verify_token(self, token: str) -> AccessToken | None:
        name, now = hashlib.sha256(token.encode()).hexdigest(), time.time()
        if (hit := self.known.get(name)) and hit[0] > now:
            return hit[1]
        if self.refused.get(name, 0) > now:
            return None
        claims = claims_of(token)
        exp = claims.get("exp") if isinstance(claims.get("exp"), (int, float)) else None
        if not claims or (exp and exp < now):   # not one of Supabase's tokens, or too old: no need to ask
            return None
        try:
            async with httpx.AsyncClient(timeout=10, transport=self.transport) as http:
                r = await http.get(f"{self.url}/auth/v1/user", headers={"apikey": self.key, "Authorization": f"Bearer {token}"})
        except httpx.HTTPError as exc:
            logger.warning("could not check a token: %s", type(exc).__name__)
            raise Unreachable from None
        if r.status_code == 429 or r.status_code >= 500:
            logger.warning("could not check a token: HTTP %s", r.status_code)
            raise Unreachable
        user = str(r.json().get("id") or "") if r.status_code == 200 else ""
        if not user:
            self.refused = {k: v for k, v in self.refused.items() if v > now} if len(self.refused) > 1000 else self.refused
            self.refused[name] = now + REFUSED_SECONDS
            return None
        scope = claims.get("scope")
        answer = AccessToken(token=token, client_id=str(claims.get("client_id") or "travel"), subject=user, claims=claims,
                             scopes=scope.split() if isinstance(scope, str) else [], expires_at=int(exp) if exp else None)
        self.known = {k: v for k, v in self.known.items() if v[0] > now}
        self.known[name] = (min(now + KEEP_SECONDS, exp or now + KEEP_SECONDS), answer)
        return answer


async def signed_in(request: Request) -> str:
    """The map and weather services are free and shared, so only signed-in people use them through here."""
    kind, _, token = request.headers.get("authorization", "").partition(" ")
    try:
        who = await request.app.state.verifier.verify_token(token) if kind.lower() == "bearer" and token else None
    except Unreachable:
        raise HTTPException(503, "Could not check who you are. Try again shortly.") from None
    if who is None:
        raise HTTPException(401, "Sign in first")
    return who.subject
