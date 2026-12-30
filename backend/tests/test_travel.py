"""The Claude connector and the server around it, with Supabase faked. Run in backend/: pytest"""

from __future__ import annotations

import base64
import json
import re
import sys
import time
from pathlib import Path

import httpx
import pytest
from starlette.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import ask as asking, auth, connector as travel, holidays, limits, main, places  # noqa: E402
from app.settings import Settings  # noqa: E402
from mcp.client import Client  # noqa: E402

ENV = Settings({"SUPABASE_URL": "https://ref.supabase.co", "SUPABASE_KEY": "anon-key", "API_URL": "https://api.example",
                "SITE_URLS": "https://travel.example"})
LISBON = {"country": "PT", "city": "Lisbon", "lat": 38.72, "lon": -9.14}


async def call(name, args=None, answer=None, status=200):
    sent: list = []

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["authorization"] == "Bearer user-token"
        sent.append((request.url.path.rsplit("/", 1)[1], json.loads(request.content)))
        return httpx.Response(status, json=answer) if answer is not None else httpx.Response(204)

    server = travel.build_server(ENV.supabase_url, ENV.supabase_key, token_for_tests="user-token",
                                 transport=httpx.MockTransport(handler))
    async with Client(server) as client:
        result = await client.call_tool(name, args or {})
    text = result.content[0].text
    return result.is_error, (text if result.is_error else json.loads(text)), sent


async def test_reading_separates_ideas_from_trips():
    _, data, _ = await call("get_travels", answer=[{"id": 1, "idea": False}, {"id": 2, "idea": True}])
    assert [t["id"] for t in data["trips"]] == [1] and [t["id"] for t in data["ideas"]] == [2]


async def test_add_trip_sends_everything():
    err, data, sent = await call("add_trip", {"name": "Lisbon", "start": "2026-05", "stops": [LISBON]},
                                 answer={"trip_id": 7, "stop_ids": [1]})
    assert not err and data["trip_id"] == 7
    [(function, body)] = sent
    assert function == "travel_add_trip"
    assert body["p"]["start"] == "2026-05" and body["p"]["idea"] is False
    assert body["p"]["stops"][0]["city"] == "Lisbon" and body["p"]["stops"][0]["arrived"] is None


@pytest.mark.parametrize("args", [
    {"name": "x", "stops": [], "start": "May 2026"},
    {"name": "", "stops": []},
    {"name": "x", "stops": [{"country": "Portugal"}]},
    {"name": "x", "stops": [{**LISBON, "lat": 99}]},
    {"name": "x", "stops": [{**LISBON, "kind": "castle"}]},
    {"name": "x", "stops": [{**LISBON, "arrived_by": "camel"}]},
    {"name": "x", "stops": [], "people": [""]},
])
async def test_bad_input_never_reaches_the_database(args):
    err, _, sent = await call("add_trip", args, answer={})
    assert err and sent == []


async def test_a_peak_and_who_came_along():
    peak = {"country": "SI", "city": "Triglav", "lat": 46.38, "lon": 13.84, "kind": "peak", "elevation": 2864,
            "arrived_by": "foot", "favourite": True, "area": "Bohinj"}
    err, _, sent = await call("add_trip", {"name": "Alps", "stops": [peak, LISBON], "people": ["Eva"]}, answer={"trip_id": 1})
    p = sent[0][1]["p"]
    assert not err and p["people"] == ["Eva"] and p["stops"][0].items() >= peak.items()
    assert p["stops"][1]["kind"] == "city" and p["stops"][1]["favourite"] is False
    _, _, sent = await call("update_stop", {"stop_id": 4, "favourite": False, "clear": ["arrived_by"]})
    assert sent[0][1]["p"] == {"favourite": False, "arrived_by": None}
    _, _, sent = await call("update_trip", {"trip_id": 3, "people": ["Eva", "Tom"]})
    assert sent[0][1]["p"] == {"people": ["Eva", "Tom"]}


async def test_update_changes_only_what_was_given():
    _, _, sent = await call("update_trip", {"trip_id": 3, "idea": False, "start": "2027-07", "clear": ["timing"]})
    assert sent == [("travel_update_trip", {"p_id": 3, "p": {"idea": False, "start": "2027-07", "timing": None}})]
    _, _, sent = await call("update_stop", {"stop_id": 4, "position": 2})
    assert sent == [("travel_update_stop", {"p_id": 4, "p": {"position": 2}})]


@pytest.mark.parametrize("name,args", [
    ("update_trip", {"trip_id": 3}), ("update_trip", {"trip_id": 3, "clear": ["name"]}),
    ("delete", {}), ("add_stops", {"trip_id": 1, "stops": []})])
async def test_pointless_calls_are_refused(name, args):
    err, _, sent = await call(name, args)
    assert err and sent == []


async def test_delete_and_restore():
    _, _, sent = await call("delete", {"trip_ids": [1]}, answer={"trips": 1, "stops": 0})
    assert sent == [("travel_set_deleted", {"p_trips": [1], "p_stops": [], "p_deleted": True})]
    _, data, sent = await call("restore", {"trip_ids": [1]}, answer={"trips": 1, "stops": 0})
    assert sent[0][1]["p_deleted"] is False and data["restored"]["trips"] == 1


async def test_errors_say_what_happened():
    err, text, _ = await call("add_stops", {"trip_id": 9, "stops": [LISBON]},
                              answer={"message": "There is no trip 9"}, status=400)
    assert err and "There is no trip 9" in text
    err, text, _ = await call("get_travels", answer={"message": "JWT expired"}, status=401)
    assert err and "Reconnect" in text


async def test_only_reading_is_marked_read_only():
    async with Client(travel.build_server("https://x", "k", token_for_tests="t")) as client:
        tools = (await client.list_tools()).tools
    assert {t.name for t in tools if t.annotations.read_only_hint} == {"get_travels", "get_plan", "get_calendar"}
    assert {t.name for t in tools if t.annotations.destructive_hint} == {
        "update_trip", "update_stop", "delete", "save_plan_items", "arrange_day", "save_stay", "save_transport", "delete_from_plan",
        "update_list_item", "write_diary", "save_holidays", "save_best_dates", "delete_from_calendar"}


async def test_planning_sends_only_what_was_given():
    _, _, sent = await call("save_plan_items", {"trip_id": 3, "items": [{"title": "Museum", "day": "2027-04-18", "at": "10:00"}, {"id": 8, "physical": False}]}, answer=5)
    assert [b["p"] for _, b in sent] == [{"title": "Museum", "day": "2027-04-18", "at": "10:00"}, {"id": 8, "physical": False}]
    _, _, sent = await call("save_stay", {"trip_id": 3, "name": "Hut", "check_in": "2027-04-18", "check_out": "2027-04-19"}, answer=5)
    assert sent[0][1]["p"] == {"name": "Hut", "check_in": "2027-04-18", "check_out": "2027-04-19", "status": "option"}
    _, _, sent = await call("save_transport", {"trip_id": 3, "id": 4, "leaves_at": "07:05", "clear": ["price"]}, answer=4)
    assert sent[0][1]["p"] == {"id": 4, "leaves_at": "07:05", "price": None}
    _, _, sent = await call("update_trip", {"trip_id": 3, "length_days": 6, "months": [5, 9]})
    assert sent[0][1]["p"] == {"length_days": 6, "months": [5, 9]}


@pytest.mark.parametrize("name,args", [
    ("save_plan_items", {"trip_id": 3, "items": [{"day": "2027-04-18"}]}), ("save_stay", {"trip_id": 3, "name": "Hut"}),
    ("save_transport", {"trip_id": 3, "way": "plane"}), ("save_stay", {"trip_id": 3, "id": 1, "link": "javascript:1"}),
    ("add_to_list", {"list_name": "todo", "titles": ["x"]}), ("update_list_item", {"id": 1}), ("save_stay", {"trip_id": 3, "id": 1, "clear": ["name"]})])
async def test_half_given_plans_are_refused(name, args):
    err, _, sent = await call(name, args, answer=1)
    assert err and sent == []


def signed(monkeypatch):
    async def known(self, token):
        return auth.AccessToken(token=token, client_id="c", scopes=[], subject="u") if token == "t" else None
    monkeypatch.setattr(auth.Verifier, "verify_token", known)


def test_the_connector_asks_for_sign_in(monkeypatch):
    signed(monkeypatch)
    ask = dict(json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"}, headers={"Accept": "application/json, text/event-stream"})
    with TestClient(main.build(ENV), base_url="https://api.example") as client:
        refused = client.post("/mcp", **ask)
        assert refused.status_code == 401 and "/.well-known/oauth-protected-resource/mcp" in refused.headers["www-authenticate"]
        meta = client.get("/.well-known/oauth-protected-resource/mcp").json()
        assert meta["resource"] == "https://api.example/mcp" and meta["authorization_servers"] == ["https://ref.supabase.co/auth/v1"]
        ask["headers"]["Authorization"] = "Bearer t"
        assert "save_stay" in {t["name"] for t in client.post("/mcp", **ask).json()["result"]["tools"]}


def test_search_needs_sign_in_and_only_the_site_may_ask(monkeypatch):
    signed(monkeypatch)
    with TestClient(main.build(ENV), base_url="https://api.example") as client:
        assert client.get("/api/health").json() == {"ok": True}
        for path in ("/api/places?q=koln", "/api/usual?lat=1&lon=1&day=2027-01-01", "/api/elevation?osm=N1"):
            assert client.get(path).status_code == 401
        assert client.post("/api/places", json={"q": "x", "found": []}).status_code == 401
        asks = {"Origin": "https://travel.example", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization,content-type"}
        assert client.options("/api/places", headers=asks).status_code == 200
        found = client.get("/api/places?q=koln", headers={"Authorization": "Bearer t", "Origin": "https://travel.example"})
        assert found.json()[0]["city"] == "Köln" or found.json()[0]["country"] == "DE"
        assert found.headers["access-control-allow-origin"] == "https://travel.example"
        assert "access-control-allow-origin" not in client.get("/api/health", headers={"Origin": "https://evil.example"}).headers


def test_the_page_gets_its_settings(tmp_path):
    (tmp_path / "index.html").write_text('<script type="application/json" id="config">{}</script>')
    with TestClient(main.build(ENV, tmp_path), base_url="https://api.example") as client:
        assert '"supabaseUrl": "https://ref.supabase.co"' in client.get("/").text
        assert client.get("/oauth/consent").status_code == 200 and client.get("/../app/main.py").status_code == 404


def test_what_photon_found_is_sorted_with_our_cities():
    peak = {"properties": {"osm_type": "N", "osm_id": 1, "osm_key": "natural", "osm_value": "peak", "name": "Matterhorn", "countrycode": "CH", "city": "Zermatt"},
            "geometry": {"coordinates": [7.6586, 45.9764]}}
    found = places.places(places.Found(q="matterhorn", found=[{"nonsense": 1}, {"properties": None, "geometry": {}}, peak, peak]))
    assert [(p["city"], p["kind"], p["country"], p["area"], p["osm"]) for p in found] == [("Matterhorn", "peak", "CH", "Zermatt", "N1")]
    assert places.places(places.Found(q="vienna", found=[]))[0]["country"] == "AT"


def token(**claims):
    return f"x.{base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip('=')}.y"


async def test_tokens_are_asked_about_once_and_an_outage_is_not_a_refusal():
    asked, answer = [], httpx.Response(200, json={"id": "u"})

    def supabase(request):
        asked.append(request.headers["authorization"])
        return answer
    verifier = auth.Verifier("https://ref.supabase.co", "k", httpx.MockTransport(supabase))
    for junk in ("", "nonsense", "a.b.c", token(sub="u", exp=time.time() - 5)):
        assert await verifier.verify_token(junk) is None
    assert asked == []
    good, bad = token(sub="u", exp=time.time() + 900), token(sub="v")
    assert (await verifier.verify_token(good)).subject == "u" and (await verifier.verify_token(good)).subject == "u" and len(asked) == 1
    answer = httpx.Response(503)
    with pytest.raises(auth.Unreachable):
        await verifier.verify_token(bad)
    answer = httpx.Response(401, json={})
    assert await verifier.verify_token(bad) is None and await verifier.verify_token(bad) is None and len(asked) == 3


def test_an_outage_says_try_again(monkeypatch):
    async def down(self, token):
        raise auth.Unreachable
    monkeypatch.setattr(auth.Verifier, "verify_token", down)
    with TestClient(main.build(ENV), base_url="https://api.example") as client:
        assert client.get("/api/places?q=koln", headers={"Authorization": "Bearer t"}).status_code == 503
        assert client.post("/mcp", json={}, headers={"Authorization": "Bearer t"}).status_code == 503


def test_large_and_frequent_requests_are_refused(monkeypatch):
    signed(monkeypatch)
    me = {"Authorization": "Bearer t"}
    with TestClient(main.build(ENV), base_url="https://api.example") as client:
        for path in ("/api/places", "/mcp"):
            assert client.post(path, content=b"x" * (limits.BODY + 1)).status_code == 413
            assert client.post(path, content=(b"x" * 100_000 for _ in range(20))).status_code == 413   # does not say how large
        assert client.post("/api/places", json={"q": "vienna", "found": []}, headers=me).json()[0]["country"] == "AT"
        for r in (client.get("/api/health"), client.post("/mcp", json={})):
            assert "max-age" in r.headers["strict-transport-security"] and r.headers["x-content-type-options"] == "nosniff"
        codes = [client.get("/api/usual?lat=99&lon=1&day=2027-01-01", headers=me).status_code for _ in range(61)]
        assert codes[59:] == [200, 429]


def test_services_are_asked_once_and_never_hold_up_the_rest(monkeypatch):
    calls = []
    monkeypatch.setattr(asking, "answers", asking.Answers(20))
    monkeypatch.setattr(asking, "fetch", lambda url: calls.append(url) or b'{"a": 1}')
    assert asking.ask("https://x/1") == asking.ask("https://x/1") == {"a": 1} and calls == ["https://x/1"]
    asking.ask("https://x/2"), asking.ask("https://x/3")
    assert list(asking.answers.kept) == ["https://x/2", "https://x/3"] and asking.answers.size == 16   # the oldest made room
    for _ in range(asking.QUEUE):
        asking.queue.acquire()
    try:
        assert asking.ask("https://x/4") is None and asking.ask("https://x/3") == {"a": 1}
    finally:
        for _ in range(asking.QUEUE):
            asking.queue.release()


def test_a_name_full_of_spaces_is_quick():
    slow = {"properties": {"osm_type": "N", "osm_id": 1, "osm_key": "natural", "osm_value": "peak", "name": "a" + " " * 200_000 + "b", "countrycode": "CH"},
            "geometry": {"coordinates": [7, 45]}}
    began = time.monotonic()
    places.places(places.Found(q="a", found=[slow]))
    assert time.monotonic() - began < 1


async def test_a_wrong_trip_is_not_a_lost_connection():
    err, text, _ = await call("write_diary", {"trip_id": 9, "day": "2027-04-18", "text": "x"}, answer={"code": "42501", "message": "row-level security"}, status=403)
    assert err and "no such trip" in text and "Reconnect" not in text
    _, data, _ = await call("write_diary", {"trip_id": 9, "day": "2027-04-18", "text": "x"}, answer="before")
    assert data == {"saved": "2027-04-18", "replaced": "before"}
    _, _, sent = await call("update_list_item", {"id": 4, "undo": True})
    assert sent == [("travel_list_set_deleted", {"p_ids": [4], "p_deleted": False})]


async def test_best_dates_and_holidays():
    _, data, sent = await call("save_best_dates", {"dates": [{"start": "2027-09-25", "end": "2027-09-28"}, {"id": 4, "days_off": [], "note": "Sea"}]}, answer=4)
    assert sent == [("travel_dates_save", {"p_id": None, "p": {"start": "2027-09-25", "end": "2027-09-28"}}),
                    ("travel_dates_save", {"p_id": 4, "p": {"note": "Sea", "off": []}})] and data == {"ids": [4, 4]}
    for wrong in ({"start": "2027-09-25"}, {"id": 4}, {"start": "2027-09", "end": "2027-10"}):
        err, _, sent = await call("save_best_dates", {"dates": [wrong]}, answer=1)
        assert err and sent == []
    _, _, sent = await call("save_holidays", {"holidays": [{"day": "2027-09-28", "name": "Statehood Day"}]})
    assert sent == [("travel_holidays_save", {"p_days": [{"day": "2027-09-28", "name": "Statehood Day"}]})]
    _, _, sent = await call("delete_from_calendar", {"best_dates_ids": [4], "holidays": ["2027-09-28"], "undo": True})
    assert sent == [("travel_dates_set_deleted", {"p_ids": [4], "p_deleted": False}), ("travel_holidays_set_deleted", {"p_days": ["2027-09-28"], "p_deleted": False})]
    err, _, sent = await call("delete_from_calendar", {})
    assert err and sent == []


def test_holidays_are_those_of_the_whole_country(monkeypatch):
    signed(monkeypatch)
    day = {"date": "2027-01-01", "name": "New Year", "global": True, "types": ["Public"]}
    asked, answer = [], [day, {**day, "name": "Restoration Day"}, {**day, "date": "2027-01-06", "global": False}, {**day, "date": "2027-02-01", "types": ["Bank"]}]
    monkeypatch.setattr(holidays, "ask", lambda url: asked.append(url) or answer)
    with TestClient(main.build(ENV), headers={"Authorization": "Bearer t"}) as client:
        assert client.get("/api/holidays?country=CZ&year=2027").json() == [{"day": "2027-01-01", "name": "New Year, Restoration Day"}]
        assert asked == ["https://date.nager.at/api/v3/PublicHolidays/2027/CZ"]
        assert client.get("/api/holidays?country=../x&year=2027").status_code == 422
        answer = None
        assert client.get("/api/holidays?country=CZ&year=2027").json() is None
        assert client.get("/api/holidays?country=CZ&year=2027", headers={"Authorization": ""}).status_code == 401


def test_folding():
    assert places.fold("Łódź") == "lodz" and places.fold("Köln") == "koln"


def test_every_page_has_an_address_everywhere():
    root = Path(__file__).resolve().parents[2]
    server = {x.split("/")[0] for x in main.PAGES}
    page = re.search(r"'(trips [a-z -]+)'", (root / "frontend/src/lib/address.ts").read_text(encoding="utf-8")).group(1).split()
    site = re.findall(r"type: rewrite, source: /([a-z/*-]+)", (root / "render.yaml").read_text(encoding="utf-8"))
    assert server == {*page, "oauth"} and sorted(site) == sorted(main.PAGES)
