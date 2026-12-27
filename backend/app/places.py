"""Place search. Cities and countries come from places.db, everything else from OpenStreetMap."""

import re
import sqlite3
import unicodedata
import urllib.parse
from pathlib import Path

from fastapi import APIRouter

from .ask import ask

router = APIRouter(prefix="/api")
HERE = Path(__file__).parent
LETTERS = str.maketrans({"ł": "l", "Ł": "L", "ø": "o", "Ø": "O", "ß": "ss", "đ": "d", "Đ": "D", "æ": "ae", "Æ": "Ae", "ı": "i", "ð": "d", "þ": "th"})


def fold(text: str) -> str:
    """Lower case without accents, so "Koln" and "koln" find Köln."""
    text = unicodedata.normalize("NFKD", text.translate(LETTERS))
    return "".join(c for c in text if not unicodedata.combining(c)).casefold().strip()


def places_db() -> sqlite3.Connection:
    return sqlite3.connect(f"file:{HERE / 'places.db'}?mode=ro&immutable=1", uri=True)


with places_db() as _db:
    COUNTRIES = dict(_db.execute("select code, name from country"))


def local_places(q: str) -> list[dict]:
    """Countries and cities starting with q, the biggest cities first. "paris, us" narrows by country."""
    name, _, where = (fold(part) for part in q.partition(","))
    if len(name) < 2:
        return []
    top = name + "\U0010ffff"
    with places_db() as db:
        countries = [] if where else db.execute(
            "select code, name, folded from country where folded >= ? and folded < ? order by name limit 3", (name, top)).fetchall()
        cities = db.execute(
            """select c.name, c.country, c.region, c.lat, c.lon, c.pop, c.folded, exists(select 1 from alias where city = c.rowid and folded = ?1)
               from city c join country k on k.code = c.country
               where c.rowid in (select rowid from city where folded >= ?1 and folded < ?2
                                 union select city from alias where folded >= ?1 and folded < ?2)
                 and (?3 = '' or k.folded like ?3 || '%' or lower(k.code) = ?3 or lower(c.region) = ?3)
               order by c.pop desc limit 8""", (name, top, where)).fetchall()
    return [place(None, c, None, None, exact=f == name) for c, n, f in countries] + [
        place(n, c, la, lo, area=g, exact=f == name or bool(a), big=(pop or 0) >= 100_000) for n, c, g, la, lo, pop, f, a in cities]


def place(name, country, lat, lon, *, kind="city", what="", area="", osm=None, exact=False, big=False) -> dict:
    return {"city": name, "country": country, "country_name": COUNTRIES.get(country, country), "lat": lat, "lon": lon,
            "kind": kind, "what": what or ("city" if name else "whole country"), "area": area, "osm": osm, "exact": exact, "big": big}


# ---------- everything that is not a city: OpenStreetMap, through two free services ----------

SKIP = ("highway", "office", "shop", "information", "landuse", "emergency")


def kind_of(key: str, value: str) -> str | None:
    if key == "place":
        return None if value in ("country", "state", "county", "postcode", "house", "continent", "ocean") else (
            "nature" if value in ("island", "islet", "archipelago", "sea") else "other" if value in ("locality", "region", "square") else "city")
    if key == "natural":
        return "peak" if value in ("peak", "volcano") else None if value in ("tree", "tree_row") else "nature"
    if key in ("waterway", "water", "mountain_pass", "geological"):
        return None if value == "dam" else "nature"
    if key == "boundary":
        return "nature" if value in ("national_park", "protected_area") else "city" if value == "administrative" else None
    if key == "leisure":
        return "nature" if value in ("nature_reserve", "park", "garden", "beach_resort") else "sight" if value in ("stadium", "water_park", "marina", "sports_centre") else None
    if key == "tourism":
        return "stay" if value in ("hotel", "hostel", "guest_house", "motel", "apartment", "chalet", "camp_site", "caravan_site", "alpine_hut", "wilderness_hut") else "sight"
    if key == "historic":
        return None if value in ("wayside_cross", "wayside_shrine", "boundary_stone", "milestone") else "sight"
    if key == "amenity":
        return "food" if value in ("restaurant", "cafe", "bar", "pub", "fast_food", "ice_cream", "biergarten", "food_court") else (
            "sight" if value in ("place_of_worship", "theatre", "arts_centre", "marketplace", "monastery", "university", "planetarium") else None)
    if key in ("man_made", "aerialway", "railway", "aeroway", "bridge", "piste", "attraction"):
        return "sight" if value in ("lighthouse", "tower", "bridge", "observatory", "windmill") or key == "attraction" else (
            "other" if value in ("station", "aerodrome", "halt", "yes") else None)
    return None


def names(text: str) -> list[str]:
    """Places on a border carry both names: "Śnieżka / Sněžka"."""
    return [fold(part) for part in re.split(r"\s*/\s*| - ", text)] + [fold(text)]


def from_photon(feature: dict, wanted: str) -> dict | None:
    p, (lon, lat) = feature["properties"], feature["geometry"]["coordinates"]
    kind, name, code = kind_of(p.get("osm_key", ""), p.get("osm_value", "")), p.get("name"), (p.get("countrycode") or "").upper()
    if p.get("osm_key") == "boundary" and kind == "city" and p.get("type") not in ("city", "district", "locality"):
        return None
    if p.get("osm_key") == "building" and name:   # some castles and halls are only that; the rest must match what was typed
        words = lambda text: set(re.findall(r"\w+", fold(text)))
        kind = "sight" if len(wanted) > 4 and words(wanted) <= words(name) else None
    if not kind or not name or code not in COUNTRIES:
        return None
    area = next((p[k] for k in ("city", "district", "county", "state") if p.get(k) and fold(p[k]) != fold(name)), "")
    what = "building" if p["osm_key"] == "building" else {"city": "city", "town": "town", "yes": p["osm_key"]}.get(p["osm_value"], p["osm_value"])
    what = "town or village" if what in ("administrative", "municipality", "township") else "place" if what == "locality" else what.replace("_", " ")
    return place(name[:200], code, round(lat, 5), round(lon, 5), kind=kind, what=what, area=area[:200],
                 osm=f"{p['osm_type']}{p['osm_id']}" if p.get("osm_id") else None, exact=wanted in names(name))


def same(a: dict, b: dict) -> bool:
    if a["country"] != b["country"] or a["lat"] is None or b["lat"] is None or fold(a["city"]) != fold(b["city"]):
        return False
    return (a["kind"] == b["kind"]) and abs(a["lat"] - b["lat"]) < .12 and abs(a["lon"] - b["lon"]) < .12


@router.get("/places")
def places(q: str = "", more: bool = False, lat: float | None = None, lon: float | None = None):
    """Places matching q. Cities and countries come from this machine at once; more=1 adds peaks,
    rivers, sights and everything else from OpenStreetMap, preferring what is near lat/lon."""
    q = q[:80].strip()
    local = local_places(q)
    if not more or len(q) < 3:
        return local
    name, _, where = q.partition(",")
    params = {"q": f"{name.strip()} {where.strip()}".strip(), "limit": 25, "lang": "en"}
    if lat is not None and lon is not None:
        params |= {"lat": round(lat, 1), "lon": round(lon, 1), "zoom": 7, "location_bias_scale": .4}
    found = ask("https://photon.komoot.io/api/?" + urllib.parse.urlencode(params) + "".join(f"&osm_tag=!{k}" for k in SKIP))
    out = [p for p in local if p["exact"] and (p["city"] is None or p["big"])]
    for feature in (found or {}).get("features", []):
        p = from_photon(feature, fold(name))
        if p and not any(same(p, o) for o in out):
            out.append(p)
    out += [p for p in local if p not in out and not any(same(p, o) for o in out)]
    # First what is written exactly like this, accents included, then the same without accents. Within
    # that, countries and big cities, then the order OpenStreetMap gives.
    typed = name.strip().casefold()
    accents = typed != fold(typed)
    def rank(p):
        parts = [x.strip() for x in re.split(r"/| - ", (p["city"] or p["country_name"]).casefold())]
        # A peak with a name in two languages is the well known one, not a hill that shares its name.
        return accents and typed not in parts, not p["exact"], not (p["kind"] == "peak" and "/" in p["city"])
    return sorted(out, key=rank)[:12]


@router.get("/elevation")
def elevation(osm: str):
    """The height of a peak in metres, as written in OpenStreetMap."""
    if not re.fullmatch(r"[NWR]\d{1,14}", osm):
        return {"elevation": None}
    found = ask(f"https://nominatim.openstreetmap.org/lookup?osm_ids={osm}&format=jsonv2&extratags=1")
    text = str(((found or [{}])[0].get("extratags") or {}).get("ele", "")) if found else ""
    m = re.match(r"\s*(-?\d+)", text)
    return {"elevation": int(m[1]) if m and -500 < int(m[1]) < 9000 else None}


@router.get("/at")
def at(lat: float, lon: float):
    """Which country and area a spot on the map is in."""
    found = ask(f"https://photon.komoot.io/reverse?lat={lat:.4f}&lon={lon:.4f}&lang=en&radius=20&limit=1")
    p = ((found or {}).get("features") or [{"properties": {}}])[0]["properties"]
    code = (p.get("countrycode") or "").upper()
    return {"country": code if code in COUNTRIES else None, "area": p.get("city") or p.get("county") or p.get("state") or ""}
