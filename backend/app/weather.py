"""Temperature along the route.

Default: a climate model (monthly Tamil Nadu means + daily cycle + altitude lapse rate).
Optional: set USE_LIVE_WEATHER=true to use the Open-Meteo hourly forecast (free, no key).
Any network failure falls back to the climate model.
"""
import math
import os
from datetime import datetime

import httpx

MONTH_T = [25.5, 27, 29.5, 32, 34, 33, 32, 31.5, 31, 29, 27, 25.5]
_cache = {}


def climate_temp(month_index, hour, elevation_m):
    return MONTH_T[month_index] + 4.5 * math.sin((hour - 9) / 24 * 2 * math.pi) - 6.5 * elevation_m / 1000


def live_enabled():
    return os.getenv("USE_LIVE_WEATHER", "false").lower() in ("1", "true", "yes")


def live_hourly(lat, lon, day: datetime):
    """Return {hour: temp_c} for that date or None."""
    key = (round(lat, 2), round(lon, 2), day.date().isoformat())
    if key in _cache:
        return _cache[key]
    try:
        r = httpx.get(
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": lat, "longitude": lon, "hourly": "temperature_2m",
                "timezone": "Asia/Kolkata", "start_date": key[2], "end_date": key[2],
            },
            timeout=3.0,
        )
        r.raise_for_status()
        js = r.json()["hourly"]
        temps = {int(t[11:13]): v for t, v in zip(js["time"], js["temperature_2m"]) if v is not None}
        _cache[key] = temps or None
    except Exception:
        _cache[key] = None
    return _cache[key]
