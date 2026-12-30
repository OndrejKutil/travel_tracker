"""Public holidays of a country, from Nager.Date."""

from typing import Annotated

from fastapi import APIRouter, Query

from .ask import ask

router = APIRouter(prefix="/api")


@router.get("/holidays")
def holidays(country: Annotated[str, Query(pattern="^[A-Z]{2}$")], year: Annotated[int, Query(ge=2000, le=2100)]):
    """The days off for everyone in the country. Those of single regions, banks or schools are left out. Null if there is no answer."""
    found = ask(f"https://date.nager.at/api/v3/PublicHolidays/{year}/{country}")
    if not isinstance(found, list):
        return None
    days: dict[str, str] = {}
    for h in found:
        if h.get("global") and "Public" in (h.get("types") or []):
            days[h["date"]] = f"{days[h['date']]}, {h['name']}" if h["date"] in days else h["name"]
    return [{"day": day, "name": name[:200]} for day, name in sorted(days.items())]
