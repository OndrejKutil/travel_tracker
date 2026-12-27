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


def claims_of(token: str) -> dict:
    """The JWT payload, unverified. Only used after Supabase accepted the token."""
    try:
        payload = token.split(".")[1]
        return json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    except (IndexError, ValueError):
        return {}


class Verifier:
    """The MCP SDK's TokenVerifier, also used for the page's own requests."""

    def __init__(self, supabase_url: str, key: str, transport: httpx.AsyncBaseTransport | None = None):
        self.url, self.key, self.transport = supabase_url, key, transport
        self.known: dict[str, tuple[float, AccessToken]] = {}

    async def verify_token(self, token: str) -> AccessToken | None:
        name, now = hashlib.sha256(token.encode()).hexdigest(), time.time()
        if (hit := self.known.get(name)) and hit[0] > now:
            return hit[1]
        try:
            async with httpx.AsyncClient(timeout=10, transport=self.transport) as http:
                r = await http.get(f"{self.url}/auth/v1/user", headers={"apikey": self.key, "Authorization": f"Bearer {token}"})
        except httpx.HTTPError as exc:
            logger.warning("could not check a token: %s", type(exc).__name__)
            return None
        user = str(r.json().get("id") or "") if r.status_code == 200 else ""
        if not user:
            return None
        claims = claims_of(token)
        exp = claims.get("exp") if isinstance(claims.get("exp"), (int, float)) else None
        if exp and exp < now:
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
    who = await request.app.state.verifier.verify_token(token) if kind.lower() == "bearer" and token else None
    if who is None:
        raise HTTPException(401, "Sign in first")
    return who.subject
