"""The travel tracker's server: place search, weather, public holidays, the Claude connector at /mcp, and the page itself if it is built.

The trips live in Supabase; the page and the connector read and change them there with the user's own token.
"""

import json
import mimetypes
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from mcp.server.auth.settings import AuthSettings
from mcp.server.transport_security import TransportSecuritySettings
from starlette.datastructures import MutableHeaders
from starlette.middleware.gzip import GZipMiddleware

from . import connector, holidays, places, weather
from .auth import Unreachable, Verifier
from .limits import BodyLimit, Pace
from .settings import Settings

PAGE = Path(__file__).resolve().parents[2] / "frontend" / "dist"
TILES = "https://tiles.openfreemap.org https://s3.amazonaws.com/elevation-tiles-prod/"  # map and hills
SAFE = {"Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff", "Strict-Transport-Security": "max-age=31536000",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=()"}
PAGES = ("trips places ideas calendar profile claude new new-idea new-day new-countries signin signup reset privacy terms sources "   # and in frontend/src/lib/address.ts
         "places/* calendar/* trip/* plan/* edit/* country/* region/* shared/* oauth/consent").split()             # and in render.yaml
mimetypes.add_type("text/javascript", ".mjs")
mimetypes.add_type("text/javascript", ".js")


class Headers:
    """What every answer carries. Not Starlette's helper, which logs an error for each search the page gave up on."""

    def __init__(self, app, policy: str):
        self.app, self.policy = app, policy

    async def __call__(self, scope, receive, send):
        async def more(message):
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                forever = scope["path"].startswith("/assets/") and message["status"] == 200
                headers.setdefault("Cache-Control", "public, max-age=31536000, immutable" if forever else "no-cache")
                headers.update({**SAFE, "Content-Security-Policy": self.policy})
            await send(message)

        await self.app(scope, receive, more if scope["type"] == "http" else send)


class Connector:
    """Sends the connector's own addresses to it whole, with its sign-in layer; the rest goes on."""

    PATHS = ("/mcp", "/.well-known/oauth-protected-resource/mcp")

    def __init__(self, app, trips, verifier):
        self.app, self.trips, self.verifier = app, trips, verifier

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["path"] not in self.PATHS:
            return await self.app(scope, receive, send)

        async def safe(message):
            if message["type"] == "http.response.start":
                message = {**message, "headers": [*message.get("headers", []), *((k.lower().encode(), v.encode()) for k, v in SAFE.items())]}
            await send(message)

        kind, _, token = dict(scope["headers"]).get(b"authorization", b"").decode("latin-1").partition(" ")
        try:   # the sign-in layer finds the answer remembered
            if kind.lower() == "bearer" and token:
                await self.verifier.verify_token(token)
        except Unreachable:   # a refusal would make Claude ask the user to connect again
            return await JSONResponse({"detail": "Could not check who you are. Try again shortly."}, 503)(scope, receive, safe)
        await self.trips(scope, receive, safe)


def build(settings: Settings, page: Path = PAGE) -> FastAPI:
    verifier = Verifier(settings.supabase_url, settings.supabase_key)
    trips = connector.build_server(
        settings.supabase_url, settings.supabase_key, token_verifier=verifier,
        auth=AuthSettings(issuer_url=f"{settings.supabase_url}/auth/v1", resource_server_url=f"{settings.api_url}/mcp",
                          validate_token_resource=False))  # Supabase does not bind tokens to a resource
    api = urlsplit(settings.api_url)
    local = ["127.0.0.1:*", "localhost:*"]
    trips_app = trips.streamable_http_app(
        streamable_http_path="/mcp", stateless_http=True, json_response=True,
        transport_security=TransportSecuritySettings(
            enable_dns_rebinding_protection=True, allowed_hosts=[*local, api.netloc],
            allowed_origins=[*(f"http://{h}" for h in local), f"{api.scheme}://{api.netloc}"]))

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        async with trips.session_manager.run():
            yield

    app = FastAPI(title="Travel tracker", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
    app.state.verifier = verifier
    app.add_middleware(GZipMiddleware, minimum_size=2000)
    if settings.site_urls:
        app.add_middleware(CORSMiddleware, allow_origins=settings.site_urls, allow_methods=["GET", "POST"], allow_headers=["authorization", "content-type"], max_age=86400)

    policy = (f"default-src 'self'; connect-src 'self' {settings.supabase_url} https://photon.komoot.io {TILES}; style-src 'self' 'unsafe-inline'; "
              "worker-src 'self' blob:; img-src 'self' data: blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
    app.add_middleware(Headers, policy=policy)
    app.add_middleware(Connector, trips=trips_app, verifier=verifier)
    app.add_middleware(BodyLimit)  # last added runs first

    @app.get("/api/health")
    async def health():  # answers even when every worker is waiting for a map service
        return {"ok": True}

    app.include_router(places.router, dependencies=[Depends(Pace(240))])   # a search asks with every few letters
    app.include_router(weather.router, dependencies=[Depends(Pace(60))])
    app.include_router(holidays.router, dependencies=[Depends(Pace(20))])

    if (page / "index.html").exists():
        config = json.dumps({"supabaseUrl": settings.supabase_url, "supabaseKey": settings.supabase_key, "apiUrl": ""}).replace("<", "\\u003c")
        html = (page / "index.html").read_text(encoding="utf-8").replace('id="config">{}<', f'id="config">{config}<')

        def index():
            return HTMLResponse(html)

        for path in ("", *PAGES):
            app.add_api_route("/" + path.replace("*", "{rest:path}"), index)

        app.mount("/", StaticFiles(directory=page))
    return app


def __getattr__(name: str):
    if name == "app":  # built on first use, so tests can import this without the environment
        return build(Settings())
    raise AttributeError(name)
