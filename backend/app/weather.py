"""Past and usual weather, from Open-Meteo's archive."""

from datetime import date

from fastapi import APIRouter

from .ask import ask

router = APIRouter(prefix="/api")

WEATHER = ((0, "clear"), (2, "partly cloudy"), (3, "cloudy"), (48, "fog"), (57, "drizzle"), (67, "rain"), (77, "snow"),
           (82, "showers"), (86, "snow showers"), (99, "thunderstorms"))


@router.get("/weather")
def weather(lat: float, lon: float, start: date, end: date):
    """What the weather was like, from Open-Meteo's archive. Null while the days are not in it yet."""
    if not (-90 <= lat <= 90 and -180 <= lon <= 180 and date(1940, 1, 1) <= start <= end < date.today()) or (end - start).days > 60:
        return None
    found = ask(f"https://archive-api.open-meteo.com/v1/archive?latitude={lat:.1f}&longitude={lon:.1f}&start_date={start}&end_date={end}"
                "&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,weather_code&timezone=auto", keep=(date.today() - end).days > 7)
    daily = (found or {}).get("daily") or {}
    days = [d for d in zip(*(daily.get(k, []) for k in ("temperature_2m_max", "temperature_2m_min", "precipitation_sum", "weather_code"))) if None not in d]
    if not days:
        return None
    high, low, rain, codes = zip(*days)
    usual = max(sorted(set(codes)), key=codes.count)
    return {"high": round(max(high)), "low": round(min(low)), "wet": sum(r >= 1 for r in rain), "days": len(days),
            "sky": next(text for top, text in WEATHER if usual <= top)}


@router.get("/usual")
def usual(lat: float, lon: float, day: date):
    """What the weather is normally like around a day of the year: the same two weeks in the last five years."""
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        return None
    year = date.today().year
    found = ask(f"https://archive-api.open-meteo.com/v1/archive?latitude={lat:.1f}&longitude={lon:.1f}&start_date={year - 5}-01-01&end_date={year - 1}-12-31"
                "&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto")
    daily = (found or {}).get("daily") or {}
    middle, days = day.timetuple().tm_yday, []
    for when, high, low, rain in zip(*(daily.get(k, []) for k in ("time", "temperature_2m_max", "temperature_2m_min", "precipitation_sum"))):
        gap = abs(date.fromisoformat(when).timetuple().tm_yday - middle)
        if min(gap, 365 - gap) <= 7 and None not in (high, low, rain):
            days.append((high, low, rain))
    if not days:
        return None
    n = len(days)
    return {"high": round(sum(d[0] for d in days) / n), "low": round(sum(d[1] for d in days) / n), "dry": round(10 * sum(d[2] < 1 for d in days) / n)}
