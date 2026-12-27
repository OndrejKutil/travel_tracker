"""The travel tracker's server: place search, weather, the Claude connector at /mcp, and the page itself if it is built.

The trips live in Supabase; the page and the connector read and change them there with the user's own token.
"""

import json
import mimetypes
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from mcp.server.auth.settings import AuthSettings
from mcp.server.transport_security import TransportSecuritySettings
from starlette.middleware.gzip import GZipMiddleware

from . import connector, places, weather
from .auth import Verifier, signed_in
from .settings import Settings

PAGE = Path(__file__).resolve().parents[2] / "frontend" / "dist"
TILES = "https://tiles.openfreemap.org https://s3.amazonaws.com/elevation-tiles-prod/"  # map and hills
mimetypes.add_type("text/javascript", ".mjs")
mimetypes.add_type("text/javascript", ".js")


class Connector:
    """Sends the connector's own addresses to it whole, with its sign-in layer; the rest goes on."""

    PATHS = ("/mcp", "/.well-known/oauth-protected-resource/mcp")

    def __init__(self, app, trips):
        self.app, self.trips = app, trips

    async def __call__(self, scope, receive, send):
        mine = scope["type"] == "http" and scope["path"] in self.PATHS
        await (self.trips if mine else self.app)(scope, receive, send)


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

    @app.middleware("http")
    async def headers(request: Request, call_next):
        response = await call_next(request)
        path = request.url.path
        response.headers.setdefault("Cache-Control", "public, max-age=31536000, immutable" if path.startswith("/assets/") and response.status_code == 200 else "no-cache")
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Content-Security-Policy"] = (
            f"default-src 'self'; connect-src 'self' {settings.supabase_url} https://photon.komoot.io {TILES}; style-src 'self' 'unsafe-inline'; "
            "worker-src 'self' blob:; img-src 'self' data: blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
        return response

    app.add_middleware(Connector, trips=trips_app)  # last added runs first

    @app.get("/api/health")
    def health():
        return {"ok": True}

    app.include_router(places.router, dependencies=[Depends(signed_in)])
    app.include_router(weather.router, dependencies=[Depends(signed_in)])

    if (page / "index.html").exists():
        config = json.dumps({"supabaseUrl": settings.supabase_url, "supabaseKey": settings.supabase_key, "apiUrl": ""}).replace("<", "\\u003c")
        html = (page / "index.html").read_text(encoding="utf-8").replace('id="config">{}<', f'id="config">{config}<')

        @app.get("/")
        @app.get("/oauth/consent")
        def index():
            return HTMLResponse(html)

        app.mount("/", StaticFiles(directory=page))
    return app


def __getattr__(name: str):
    if name == "app":  # built on first use, so tests can import this without the environment
        return build(Settings())
    raise AttributeError(name)
