"""The travel connector: the user's trips and trip ideas, for Claude to read and change.

Served at /mcp by `main.py`. Everything goes through the `public.travel_*` functions in
Supabase (`supabase/migrations`) with the user's own token, so row-level security decides
who sees and changes what, and the database checks dates and places.
"""

from __future__ import annotations

from typing import Annotated, Any, Literal

import httpx
from mcp.server.auth.middleware.auth_context import get_access_token
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations
from pydantic import BaseModel, Field

HTTP_TIMEOUT = 15.0

INSTRUCTIONS = """\
The user's travel tracker: trips they took or planned, the places on each trip in order,
and trip ideas for later. They see the same data on a map on their own page.

- Call get_travels first: it returns everything, with the ids the other tools need.
- Dates are as precise as the user knows them: YYYY, YYYY-MM or YYYY-MM-DD. Never make up
  a month or a day; ask, or save the rougher date.
- A stop is any place: a city, a peak, a river or lake, a sight, a restaurant, somewhere to
  stay, or a whole country when nothing more is known. `city` holds its name whatever it is
  and `kind` says what it is. Give the coordinates yourself, as exact as you know them, and
  spell places as in the user's other trips.
- For a peak give its `elevation` in metres if you are sure of it.
- `people` on a trip are the ones who came along; reuse the names from other trips.
- An idea is a trip with idea=true and a rough `timing` in words ("a week in summer").
  When it becomes a real plan, use update_trip with idea=false and the dates.
- For a new idea always set the good `months` (1-12: weather, season, crowds) and the usual
  `length_days` yourself, unless the user said otherwise. With several places pick the months
  that suit all of them and put exceptions in the notes. Set the expected `cost` per person
  only when the user gives or asks for it.
- A trip that starts in the future is shown as planned and does not count as visited. It has a
  plan, day by day: get_plan reads it, save_plan_items, save_stay and save_transport fill it.
  Things without a day wait under "Not planned yet". Prices are per person, times are local.
- Give planned things coordinates when you know them, so they show on the map. Never invent
  booking codes, prices or times.
- Lists are to-dos and packing for a trip. The user's own packing list has no trip.
- The calendar holds the user's public holidays and their best dates to go away: a few days off
  joined with holidays and weekends into a long stretch. Before suggesting any, call get_calendar,
  look at the trips in get_travels, and ask how many days off they have left if you do not know.
  If the year has no holidays yet, save those of their `country` first, only ones you are sure of
  for that year. Best dates should give many days for few days off and not clash with a trip.
- The diary is the user's own words: save what they tell you, do not make things up.
- Say what you will add or change before doing it, unless the user already spelled it out.
  Deleting trips and places can be undone with restore, parts of a plan with
  delete_from_plan(undo=true), things on a list with update_list_item(undo=true), and best
  dates and holidays with delete_from_calendar(undo=true). After 30 days it is gone for good.
"""

Date = Annotated[str, Field(pattern=r"^\d{4}(-\d{2}(-\d{2})?)?$", description="YYYY, YYYY-MM or YYYY-MM-DD")]
Notes = Annotated[str, Field(max_length=5000)]
Name = Annotated[str, Field(min_length=1, max_length=200)]
Country = Annotated[str, Field(pattern=r"^[A-Za-z]{2}$", description="ISO 3166-1 alpha-2 code; XK for Kosovo")]

Kind = Literal["city", "peak", "nature", "sight", "food", "stay", "other"]
Way = Literal["plane", "train", "bus", "car", "boat", "bike", "foot"]
Area = Annotated[str, Field(max_length=200, description="Town, valley or region it is in")]
Metres = Annotated[int, Field(ge=-500, le=9000, description="Metres above sea level, for a peak")]
People = Annotated[list[Annotated[str, Field(min_length=1, max_length=100)]], Field(max_length=50)]


class Stop(BaseModel):
    country: Country
    city: str | None = Field(None, max_length=200, description="Name of the place, of any kind. Leave out if only the country is known")
    kind: Kind = "city"
    lat: float | None = Field(None, ge=-90, le=90, description="Required for a named place")
    lon: float | None = Field(None, ge=-180, le=180, description="Required for a named place")
    area: Area = ""
    elevation: Metres | None = None
    arrived: Date | None = None
    left: Date | None = None
    arrived_by: Way | None = Field(None, description="How they got there")
    favourite: bool = False
    notes: Notes = ""


Ids = Annotated[list[int], Field(max_length=500)]
Day = Annotated[str, Field(pattern=r"^\d{4}-\d{2}-\d{2}$", description="YYYY-MM-DD")]
Clock = Annotated[str, Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$", description="HH:MM, local time")]
Lat = Annotated[float, Field(ge=-90, le=90)]
Lon = Annotated[float, Field(ge=-180, le=180)]
Price = Annotated[float, Field(ge=0, description="Per person")]
Currency = Annotated[str, Field(pattern=r"^[A-Z]{3}$")]
Months = Annotated[list[Annotated[int, Field(ge=1, le=12)]], Field(max_length=12, description="Good months for it, 1-12")]
Length = Annotated[int, Field(ge=1, le=365, description="How many days it needs")]


class PlanItem(BaseModel):
    """Leave `id` out to add. With an id, only the fields you give change."""
    id: int | None = None
    title: str | None = Field(None, min_length=1, max_length=200, description="Required when adding")
    day: Day | None = Field(None, description="Leave out for something not planned to a day yet")
    at: Clock | None = None
    kind: Kind | None = None
    country: Country | None = None
    area: Area | None = None
    lat: Lat | None = None
    lon: Lon | None = None
    notes: Notes | None = None
    with_people: bool | None = Field(None, description="Something with other people")
    physical: bool | None = Field(None, description="Something physical: a hike, a run, climbing")


class Holiday(BaseModel):
    day: Day
    name: Name


class BestDates(BaseModel):
    """Leave `id` out to add. With an id, only the fields you give change."""
    id: int | None = None
    start: Day | None = Field(None, description="First free day, also a weekend or a holiday. Required when adding")
    end: Day | None = Field(None, description="Last free day. Required when adding")
    days_off: Annotated[list[Day], Field(max_length=100)] | None = Field(
        None, description="Days to take off work. Leave out for every working day among the dates")
    note: Annotated[str, Field(max_length=500)] | None = Field(None, description="Why these are good, in a few words")


READS = ToolAnnotations(read_only_hint=True, destructive_hint=False, idempotent_hint=True, open_world_hint=False)
ADDS = ToolAnnotations(read_only_hint=False, destructive_hint=False, idempotent_hint=False, open_world_hint=False)
CHANGES = ToolAnnotations(read_only_hint=False, destructive_hint=True, idempotent_hint=True, open_world_hint=False)


def _changes(fields: dict[str, Any], clear: list[str], clearable: set[str]) -> dict[str, Any]:
    """Only what was given changes; `clear` empties fields."""
    unknown = set(clear) - clearable
    if unknown:
        raise ToolError(f"Cannot clear {', '.join(sorted(unknown))}. Possible: {', '.join(sorted(clearable))}.")
    changes = {k: v for k, v in fields.items() if v is not None} | {k: None for k in clear}
    if not changes:
        raise ToolError("Nothing to change was given.")
    return changes


def _code(resp: httpx.Response) -> str:
    try:
        return str(resp.json().get("code") or "")
    except (ValueError, AttributeError):
        return ""


def build_server(supabase_url: str, anon_key: str, *, transport: httpx.AsyncBaseTransport | None = None,
                 token_for_tests: str | None = None, **server_kwargs) -> MCPServer:
    server = MCPServer("travel", instructions=INSTRUCTIONS, **server_kwargs)

    async def rpc(function: str, **args) -> Any:
        access = get_access_token()
        token = access.token if access is not None else token_for_tests
        if not token:
            raise ToolError("Not authenticated: reconnect the Travel connector.")
        try:
            async with httpx.AsyncClient(timeout=HTTP_TIMEOUT, transport=transport) as http:
                resp = await http.post(f"{supabase_url}/rest/v1/rpc/{function}", json=args,
                                       headers={"apikey": anon_key, "Authorization": f"Bearer {token}"})
        except httpx.ConnectError as exc:
            raise ToolError("Could not reach the travel database; nothing was changed. Try again shortly.") from exc
        except httpx.HTTPError as exc:
            raise ToolError("The travel database did not answer in time. If this was a change, check with "
                            "get_travels whether it was saved before trying again.") from exc
        if resp.status_code == 403 and _code(resp) == "42501":
            raise ToolError("Not saved: there is no such trip in this account. Look up the ids with get_travels.")
        if resp.status_code in (401, 403):
            raise ToolError("The travel database refused this account. Reconnect the connector with the "
                            "account that owns the data.")
        if resp.status_code >= 400:
            try:
                why = resp.json().get("message") or ""
            except ValueError:
                why = ""
            raise ToolError(f"Not saved: {why or f'error {resp.status_code}'}")
        return resp.json() if resp.content else None

    @server.tool(annotations=READS)
    async def get_travels() -> dict:
        """Every trip and trip idea with its stops in order, newest first, with their ids."""
        everything = await rpc("travel_data")
        return {"trips": [t for t in everything if not t["idea"]], "ideas": [t for t in everything if t["idea"]]}

    @server.tool(annotations=ADDS)
    async def add_trip(name: Name, stops: Annotated[list[Stop], Field(max_length=200)], start: Date | None = None, end: Date | None = None,
                       notes: Notes = "", idea: bool = False,
                       timing: Annotated[str, Field(max_length=200)] = "", people: People = [], cost: Price | None = None,
                       currency: Currency | None = None, rating: Annotated[int, Field(ge=1, le=5)] | None = None,
                       length_days: Length | None = None, months: Months = []) -> dict:
        """Add a trip with its stops in the order visited, or a trip idea (idea=true, with a
        rough `timing` in words instead of dates)."""
        return await rpc("travel_add_trip", p={
            "name": name, "start": start, "end": end, "notes": notes, "idea": idea, "timing": timing,
            "people": people, "cost": cost, "currency": currency, "rating": rating,
            "length_days": length_days, "months": months, "stops": [s.model_dump() for s in stops]})

    @server.tool(annotations=CHANGES)
    async def update_trip(trip_id: int, name: Name | None = None, start: Date | None = None,
                          end: Date | None = None, notes: Notes | None = None, idea: bool | None = None,
                          timing: Annotated[str, Field(max_length=200)] | None = None, people: People | None = None,
                          cost: Price | None = None, currency: Currency | None = None,
                          rating: Annotated[int, Field(ge=1, le=5)] | None = None,
                          length_days: Length | None = None, months: Months | None = None,
                          clear: list[str] = []) -> dict:
        """Change a trip or idea; anything left out stays as it is. `clear` empties any of
        start, end, notes, timing, people, cost, rating, length_days, months. `people` replaces the whole list. idea=false turns
        an idea into a real trip."""
        await rpc("travel_update_trip", p_id=trip_id, p=_changes(
            {"name": name, "start": start, "end": end, "notes": notes, "idea": idea, "timing": timing,
             "people": people, "cost": cost, "currency": currency, "rating": rating,
             "length_days": length_days, "months": months},
            clear, {"start", "end", "notes", "timing", "people", "cost", "rating", "length_days", "months"}))
        return {"updated_trip": trip_id}

    @server.tool(annotations=ADDS)
    async def add_stops(trip_id: int, stops: Annotated[list[Stop], Field(min_length=1, max_length=200)]) -> dict:
        """Add places to the end of a trip or idea. To put one elsewhere, change its
        `position` afterwards with update_stop."""
        return {"stop_ids": await rpc("travel_add_stops", p_trip=trip_id, p_stops=[s.model_dump() for s in stops])}

    @server.tool(annotations=CHANGES)
    async def update_stop(stop_id: int, country: Country | None = None, city: str | None = None,
                          lat: Annotated[float, Field(ge=-90, le=90)] | None = None,
                          lon: Annotated[float, Field(ge=-180, le=180)] | None = None,
                          arrived: Date | None = None, left: Date | None = None, notes: Notes | None = None,
                          kind: Kind | None = None, area: Area | None = None, elevation: Metres | None = None,
                          arrived_by: Way | None = None, favourite: bool | None = None,
                          position: int | None = None, clear: list[str] = []) -> dict:
        """Change one place; anything left out stays as it is. `clear` empties any of city,
        lat, lon, arrived, left, notes, area, elevation, arrived_by. A new place needs new coordinates. Stops are ordered
        by `position` (1, 2, 3...), so reordering means setting it on each stop that moves."""
        await rpc("travel_update_stop", p_id=stop_id, p=_changes(
            {"country": country, "city": city, "lat": lat, "lon": lon, "arrived": arrived, "left": left,
             "notes": notes, "position": position, "kind": kind, "area": area, "elevation": elevation,
             "arrived_by": arrived_by, "favourite": favourite},
            clear, {"city", "lat", "lon", "arrived", "left", "notes", "area", "elevation", "arrived_by"}))
        return {"updated_stop": stop_id}

    @server.tool(annotations=CHANGES)
    async def delete(trip_ids: Ids = [], stop_ids: Ids = []) -> dict:
        """Delete trips, ideas or single stops. Only when the user asks. `restore` undoes it."""
        return {"deleted": await _set_deleted(trip_ids, stop_ids, True)}

    @server.tool(annotations=ADDS)
    async def restore(trip_ids: Ids = [], stop_ids: Ids = []) -> dict:
        """Bring back deleted trips, ideas or stops by the ids they had."""
        return {"restored": await _set_deleted(trip_ids, stop_ids, False)}

    # ---------- the plan of a coming trip ----------

    @server.tool(annotations=READS)
    async def get_plan(trip_id: int) -> dict:
        """One trip's plan: things to do by day, stays, transport, lists and diary, with their ids."""
        plans, lists, diary = await rpc("travel_plans"), await rpc("travel_lists"), await rpc("travel_diary")
        plan = next((p for p in plans if p["trip"] == trip_id), {"trip": trip_id, "items": [], "stays": [], "transport": []})
        return {**plan, "lists": [x for x in lists if x["trip"] == trip_id], "my_packing_list": [x for x in lists if x["trip"] is None],
                "diary": [d for d in diary if d["trip"] == trip_id]}

    async def _save(trip_id: int, kind: str, fields: dict, clear: list[str], clearable: set[str], required: set[str]) -> int:
        given = {k: v for k, v in fields.items() if v is not None}
        if unknown := set(clear) - clearable:
            raise ToolError(f"Cannot clear {', '.join(sorted(unknown))}. Possible: {', '.join(sorted(clearable))}.")
        if "id" not in given and (missing := required - set(given)):
            raise ToolError(f"To add one, also give: {', '.join(sorted(missing))}.")
        return await rpc("travel_plan_save", p_trip=trip_id, p_type=kind, p=given | {k: None for k in clear})

    @server.tool(annotations=CHANGES)
    async def save_plan_items(trip_id: int, items: Annotated[list[PlanItem], Field(min_length=1, max_length=60)]) -> dict:
        """Add or change things to do on a trip. New ones go to the end of their day; to set the
        order use arrange_day."""
        if any(i.id is None and not i.title for i in items):
            raise ToolError("A new thing to do needs a title.")
        ids = []
        for item in items:
            try:
                ids.append(await rpc("travel_plan_save", p_trip=trip_id, p_type="item", p=item.model_dump(exclude_none=True)))
            except ToolError as exc:
                raise ToolError(f"{exc} Saved before that: {ids or 'nothing'}.") from exc
        return {"item_ids": ids}

    @server.tool(annotations=CHANGES)
    async def arrange_day(trip_id: int, item_ids: Annotated[list[int], Field(min_length=1, max_length=200)], day: Day | None = None) -> dict:
        """Put these things on a day in this order. Without a day they go back to "Not planned yet"."""
        await rpc("travel_plan_arrange", p_trip=trip_id, p_day=day, p_keys=[f"item:{i}" for i in item_ids])
        return {"arranged": len(item_ids)}

    @server.tool(annotations=CHANGES)
    async def save_stay(trip_id: int, id: int | None = None, name: Name | None = None, check_in: Day | None = None,
                        check_out: Day | None = None, status: Literal["option", "chosen", "booked"] | None = None,
                        check_in_at: Clock | None = None, place: Annotated[str, Field(max_length=300)] | None = None,
                        lat: Lat | None = None, lon: Lon | None = None, price: Price | None = None,
                        currency: Currency | None = None, cancel_by: Day | None = None,
                        link: Annotated[str, Field(pattern=r"^https?://", max_length=2000)] | None = None,
                        notes: Notes | None = None, clear: list[str] = []) -> dict:
        """Add a place to sleep, or change one by id. status "option" is one to compare, "chosen" is
        picked but not booked. `price` is per person for the whole stay. `clear` empties any of
        check_in_at, price, cancel_by, lat, lon."""
        fields = {"id": id, "name": name, "check_in": check_in, "check_out": check_out, "check_in_at": check_in_at, "place": place,
                  "status": status or (None if id else "option"), "lat": lat, "lon": lon, "price": price, "currency": currency,
                  "cancel_by": cancel_by, "link": link, "notes": notes}
        return {"stay_id": await _save(trip_id, "stay", fields, clear, {"check_in_at", "price", "cancel_by", "lat", "lon"},
                                       {"name", "check_in", "check_out"})}

    @server.tool(annotations=CHANGES)
    async def save_transport(trip_id: int, id: int | None = None, way: Literal["plane", "train", "bus", "car", "boat"] | None = None,
                             from_name: Name | None = None, to_name: Name | None = None, leaves_on: Day | None = None,
                             leaves_at: Clock | None = None, arrives_on: Day | None = None, arrives_at: Clock | None = None,
                             status: Literal["open", "booked", "none"] | None = None,
                             from_lat: Lat | None = None, from_lon: Lon | None = None, to_lat: Lat | None = None, to_lon: Lon | None = None,
                             price: Price | None = None, currency: Currency | None = None,
                             number: Annotated[str, Field(max_length=100)] | None = None, baggage: Area | None = None,
                             seat: Annotated[str, Field(max_length=100)] | None = None, terminal: Annotated[str, Field(max_length=100)] | None = None,
                             code: Annotated[str, Field(max_length=100, description="Booking code")] | None = None,
                             notes: Notes | None = None, clear: list[str] = []) -> dict:
        """Add a flight, train, bus, car ride or boat, or change one by id. status "open" still needs
        booking, "none" needs no booking. `clear` empties any of leaves_at, arrives_on, arrives_at, price."""
        fields = {"id": id, "way": way, "from_name": from_name, "to_name": to_name, "leaves_on": leaves_on, "leaves_at": leaves_at,
                  "arrives_on": arrives_on, "arrives_at": arrives_at, "status": status or (None if id else "open"), "from_lat": from_lat,
                  "from_lon": from_lon, "to_lat": to_lat, "to_lon": to_lon, "price": price, "currency": currency, "number": number,
                  "baggage": baggage, "seat": seat, "terminal": terminal, "code": code, "notes": notes}
        return {"transport_id": await _save(trip_id, "transport", fields, clear, {"leaves_at", "arrives_on", "arrives_at", "price"},
                                            {"way", "from_name", "to_name", "leaves_on"})}

    @server.tool(annotations=CHANGES)
    async def delete_from_plan(kind: Literal["item", "stay", "transport"], id: int, undo: bool = False) -> dict:
        """Take one thing out of a plan. Only when the user asks. undo=true brings it back."""
        await rpc("travel_plan_set_deleted", p_type=kind, p_id=id, p_deleted=not undo)
        return {"restored" if undo else "deleted": id}

    # ---------- lists and diary ----------

    @server.tool(annotations=ADDS)
    async def add_to_list(list_name: Literal["todo", "packing"], titles: Annotated[list[Name], Field(min_length=1, max_length=60)],
                          trip_id: int | None = None, due: Day | None = None) -> dict:
        """Add to-dos or things to pack to a trip. Packing without a trip goes to the user's own
        packing list, which they reuse for every trip. `due` is for to-dos."""
        if trip_id is None and (list_name == "todo" or due):
            raise ToolError("To-dos need a trip.")
        ids = []
        for title in titles:
            try:
                ids.append(await rpc("travel_list_save", p_id=None, p={"trip": trip_id, "list": list_name, "title": title, "due": due}))
            except ToolError as exc:
                raise ToolError(f"{exc} Saved before that: {titles[:len(ids)] or 'nothing'}.") from exc
        return {"ids": ids}

    @server.tool(annotations=CHANGES)
    async def update_list_item(id: int, title: Name | None = None, done: bool | None = None, due: Day | None = None, delete: bool = False,
                               undo: bool = False) -> dict:
        """Tick, rename, set a due date, or delete one thing on a list. undo=true brings a deleted one back."""
        if delete or undo:
            await rpc("travel_list_set_deleted", p_ids=[id], p_deleted=not undo)
            return {"restored" if undo else "deleted": id}
        await rpc("travel_list_save", p_id=id, p=_changes({"title": title, "done": done, "due": due}, [], set()))
        return {"updated": id}

    @server.tool(annotations=CHANGES)
    async def write_diary(trip_id: int, day: Day, text: Annotated[str, Field(min_length=1, max_length=10000)]) -> dict:
        """Write the diary of one day of a trip. This replaces what is there, so read it with
        get_plan first and keep what should stay. `replaced` is the text that was there, to undo it."""
        before = await rpc("travel_diary_save", p_trip=trip_id, p_day=day, p_text=text)
        return {"saved": day, "replaced": before}

    # ---------- the calendar ----------

    @server.tool(annotations=READS)
    async def get_calendar() -> dict:
        """The user's country, public holidays, and best dates to go away with the days off (`off`) each needs."""
        return await rpc("travel_calendar")

    @server.tool(annotations=CHANGES)
    async def save_holidays(holidays: Annotated[list[Holiday], Field(min_length=1, max_length=100)]) -> dict:
        """Add public holidays to the calendar. A day that has one already gets the new name."""
        await rpc("travel_holidays_save", p_days=[h.model_dump() for h in holidays])
        return {"saved": len(holidays)}

    @server.tool(annotations=CHANGES)
    async def save_best_dates(dates: Annotated[list[BestDates], Field(min_length=1, max_length=30)]) -> dict:
        """Add or change the best dates to go away. Without `days_off`, weekends and saved holidays are not counted as days off."""
        if any(d.id is None and not (d.start and d.end) for d in dates):
            raise ToolError("New dates need a start and an end.")
        if any(d.id is not None and d.model_dump(exclude_none=True).keys() == {"id"} for d in dates):
            raise ToolError("Nothing to change was given.")
        ids = []
        for d in dates:
            fields = d.model_dump(exclude_none=True, exclude={"id", "days_off"})
            if d.days_off is not None:
                fields["off"] = d.days_off
            try:
                ids.append(await rpc("travel_dates_save", p_id=d.id, p=fields))
            except ToolError as exc:
                raise ToolError(f"{exc} Saved before that: {ids or 'nothing'}.") from exc
        return {"ids": ids}

    @server.tool(annotations=CHANGES)
    async def delete_from_calendar(best_dates_ids: Ids = [], holidays: Annotated[list[Day], Field(max_length=100)] = [],
                                   undo: bool = False) -> dict:
        """Remove best dates by id, or holidays by day. Only when the user asks. undo=true brings them back."""
        if not best_dates_ids and not holidays:
            raise ToolError("Give the ids of best dates or the days of holidays.")
        if best_dates_ids:
            await rpc("travel_dates_set_deleted", p_ids=best_dates_ids, p_deleted=not undo)
        if holidays:
            await rpc("travel_holidays_set_deleted", p_days=holidays, p_deleted=not undo)
        return {"restored" if undo else "deleted": {"best_dates": best_dates_ids, "holidays": holidays}}

    async def _set_deleted(trips: list[int], stops: list[int], deleted: bool) -> dict:
        if not trips and not stops:
            raise ToolError("Give the ids of trips or stops.")
        return await rpc("travel_set_deleted", p_trips=trips, p_stops=stops, p_deleted=deleted)

    return server
