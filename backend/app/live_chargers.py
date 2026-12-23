"""Aggregate real public EV charging-directory records.

Sources:
- Open Charge Map (requires OCM_API_KEY)
- OpenStreetMap / Overpass (public map data; availability depends on endpoint)

This module never manufactures stations to meet the product's 100-station target.
"""
import asyncio
import math
import os
import time
from typing import Any

import httpx
from fastapi import HTTPException

OCM_URL = "https://api.openchargemap.io/v3/poi/"
OVERPASS_URLS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]
OCM_CONNECTOR_TYPES = {
    0: "Unknown", 1: "Type 1 (J1772)", 2: "CHAdeMO", 3: "BS1363 3 Pin 13 Amp",
    4: "Blue Commando (2P+E)", 5: "LP Inductive", 6: "SP Inductive", 7: "Avcon",
    8: "Tesla (Roadster)", 9: "NEMA 5-20R", 10: "NEMA 14-30", 11: "NEMA 14-50",
    13: "Europlug 2-Pin (CEE 7/16)", 14: "NEMA 6-20", 15: "NEMA 6-15",
    16: "CEE 3 Pin", 17: "CEE 5 Pin", 18: "CEE+ 7 Pin", 21: "XLR Plug (4 pin)",
    22: "NEMA 5-15R", 23: "CEE 7/5", 24: "Wireless Charging",
    25: "Type 2 (Socket Only)", 26: "SCAME Type 3C", 27: "Tesla Supercharger",
    28: "CEE 7/4 - Schuko - Type F", 29: "Type I (AS 3112)", 30: "Tesla (Model S/X)",
    31: "Tesla Battery Swap", 32: "CCS (Type 1)", 33: "CCS (Type 2)",
    34: "IEC 60309 3-pin", 35: "IEC 60309 5-pin", 36: "SCAME Type 3A (Low Power)",
    1036: "Type 2 (Tethered Connector)", 1037: "T13 - SEC1011 (Swiss domestic 3-pin) - Type J",
    1038: "GB-T AC - GB/T 20234.2 (Socket)", 1039: "GB-T AC - GB/T 20234.2 (Tethered Cable)",
    1040: "GB-T DC - GB/T 20234.3", 1041: "Three Phase 5-Pin (AS/NZ 3123)", 1042: "NEMA TT-30R",
}
# Small process cache avoids repeatedly hitting public Overpass servers on UI refresh.
_CACHE: dict[tuple, tuple[float, dict]] = {}
_CACHE_TTL = 600
_CACHE_MAX_ENTRIES = 128



def _prune_cache(now: float | None = None) -> None:
    """Remove expired entries and cap memory for arbitrary coordinate searches."""
    current = time.time() if now is None else now
    expired = [key for key, (stored_at, _) in _CACHE.items() if current - stored_at >= _CACHE_TTL]
    for key in expired:
        _CACHE.pop(key, None)
    while len(_CACHE) >= _CACHE_MAX_ENTRIES:
        oldest_key = min(_CACHE, key=lambda key: _CACHE[key][0])
        _CACHE.pop(oldest_key, None)


def _distance_km(a_lat: float, a_lon: float, b_lat: float, b_lon: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(a_lat), math.radians(b_lat)
    dp, dl = math.radians(b_lat - a_lat), math.radians(b_lon - a_lon)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(min(1, math.sqrt(h)))


def _normalise_ocm(item: dict, lat: float, lon: float) -> dict:
    address = item.get("AddressInfo") or {}
    status = item.get("StatusType") or {}
    operator = item.get("OperatorInfo") or {}
    connections = []
    for conn in item.get("Connections") or []:
        ctype = conn.get("ConnectionType") or {}
        raw_id = ctype.get("ID", conn.get("ConnectionTypeID"))
        try:
            type_id = int(raw_id) if raw_id is not None else None
        except (TypeError, ValueError):
            type_id = None
        name = ctype.get("Title") or ctype.get("FormalName") or ctype.get("TitleEN") or OCM_CONNECTOR_TYPES.get(type_id)
        connections.append({
            "type": name, "formalName": ctype.get("FormalName"), "typeId": type_id,
            "connectionTypeId": type_id, "powerKW": conn.get("PowerKW"),
            "quantity": conn.get("Quantity"), "amps": conn.get("Amps"),
            "voltage": conn.get("Voltage"), "currentTypeId": conn.get("CurrentTypeID"),
            "isTethered": conn.get("IsTethered"),
        })
    return {
        "id": item.get("ID"), "source": "Open Charge Map", "sourceId": item.get("ID"),
        "name": address.get("Title") or "Unnamed charger", "address": address.get("AddressLine1"),
        "town": address.get("Town"), "latitude": address.get("Latitude"),
        "longitude": address.get("Longitude"), "distanceKm": address.get("Distance"),
        "operator": operator.get("Title"), "status": status.get("Title") or "Unknown",
        # OCM's DateLastStatusUpdate is a status timestamp, not a field verification.
        # Keep the semantics explicit so the trust UI does not overstate the evidence.
        "lastStatusUpdate": item.get("DateLastStatusUpdate"), "lastVerified": None,
        "connections": connections,
        "access": None, "website": None,
    }


async def _fetch_ocm(client: httpx.AsyncClient, lat: float, lon: float, distance: int) -> tuple[list, str | None]:
    key = os.getenv("OCM_API_KEY", "").strip()
    if not key:
        return [], "Open Charge Map skipped: OCM_API_KEY is not configured."
    params = {"output": "json", "countrycode": "IN", "latitude": lat, "longitude": lon,
              "distance": distance, "distanceunit": "KM", "maxresults": 100,
              "compact": True, "verbose": False, "key": key}
    try:
        response = await client.get(OCM_URL, params=params)
        response.raise_for_status()
        payload = response.json()
        return [_normalise_ocm(x, lat, lon) for x in payload if isinstance(x, dict)], None
    except (httpx.HTTPError, ValueError) as exc:
        return [], f"Open Charge Map unavailable: {type(exc).__name__}."


def _osm_connectors(tags: dict[str, Any]) -> list[dict]:
    # OSM socket tags are namespaced, e.g. socket:type2, socket:chademo:output.
    definitions = [
        ("socket:type2", "Type 2 AC"), ("socket:type1", "Type 1 (J1772)"),
        ("socket:chademo", "CHAdeMO"), ("socket:ccs", "CCS"),
        ("socket:ccs:1", "CCS (Type 1)"), ("socket:ccs:2", "CCS (Type 2)"),
        ("socket:tesla_supercharger", "Tesla Supercharger"), ("socket:tesla_destination", "Tesla Destination"),
        ("socket:schuko", "CEE 7/4 - Schuko - Type F"), ("socket:cee_blue", "Blue Commando (2P+E)"),
        ("socket:cee_red_3p", "CEE 3 Pin"), ("socket:gbt_ac", "GB-T AC"),
        ("socket:gbt_dc", "GB-T DC"), ("socket:bs1363", "BS1363 3 Pin"),
        ("socket:tesla_roadster", "Tesla Roadster"),
    ]
    out = []
    for tag, label in definitions:
        value = tags.get(tag)
        if value and str(value).lower() not in {"no", "0", "false", "none"}:
            try:
                quantity = int(str(value).split(";")[0])
            except ValueError:
                quantity = 1
            power = tags.get(f"{tag}:output") or tags.get("charging_station:output") or tags.get("output")
            try:
                power_kw = float(str(power).lower().replace("kw", "").strip().split(";")[0]) if power else None
            except ValueError:
                power_kw = None
            out.append({"type": label, "formalName": label, "typeId": None,
                        "connectionTypeId": None, "powerKW": power_kw, "quantity": quantity,
                        "amps": None, "voltage": None, "currentTypeId": None, "isTethered": None})
    # Only explicitly labelled 15A/LECCS records may enter the India 15A filter.
    domestic = " ".join(str(tags.get(k, "")) for k in ("socket:india_15a", "socket:leccs", "charging_station:connector", "description")).lower()
    if "15a" in domestic or "leccs" in domestic:
        out.append({"type": "India 15A / LECCS", "formalName": "Explicitly labelled India 15A / LECCS",
                    "typeId": None, "connectionTypeId": None, "powerKW": None, "quantity": 1,
                    "amps": 15, "voltage": None, "currentTypeId": None, "isTethered": None})
    return out


async def _fetch_osm(client: httpx.AsyncClient, lat: float, lon: float, distance: int) -> tuple[list, str | None]:
    if os.getenv("OSM_OVERPASS_ENABLED", "true").lower() not in {"1", "true", "yes", "on"}:
        return [], "OpenStreetMap source disabled by configuration."
    query = f"[out:json][timeout:25];(node(around:{distance * 1000},{lat},{lon})[amenity=charging_station];way(around:{distance * 1000},{lat},{lon})[amenity=charging_station];relation(around:{distance * 1000},{lat},{lon})[amenity=charging_station];);out center tags;"
    headers = {"User-Agent": "VoltYatra/1.0 (EV charging directory aggregator; contact: project maintainers)"}
    errors = []
    for endpoint in OVERPASS_URLS:
        try:
            response = await client.post(endpoint, data={"data": query}, headers=headers, timeout=32)
            response.raise_for_status()
            elements = response.json().get("elements", [])
            records = []
            for el in elements:
                tags = el.get("tags") or {}
                center = el.get("center") or {}
                plat = el.get("lat", center.get("lat")); plon = el.get("lon", center.get("lon"))
                if plat is None or plon is None:
                    continue
                plat, plon = float(plat), float(plon)
                km = _distance_km(lat, lon, plat, plon)
                if km > distance:
                    continue
                name = tags.get("name") or tags.get("operator") or "Unnamed OSM charging station"
                osm_type, osm_id = el.get("type", "node"), el.get("id")
                records.append({
                    "id": f"osm-{osm_type}-{osm_id}", "source": "OpenStreetMap", "sourceId": f"{osm_type}/{osm_id}",
                    "name": name, "address": ", ".join(x for x in [tags.get("addr:street"), tags.get("addr:housenumber"), tags.get("addr:suburb")] if x) or None,
                    "town": tags.get("addr:city") or tags.get("addr:town") or tags.get("addr:suburb"),
                    "latitude": plat, "longitude": plon, "distanceKm": round(km, 2),
                    "operator": tags.get("operator"), "status": "Unknown", "lastVerified": tags.get("check_date") or tags.get("survey:date"),
                    "connections": _osm_connectors(tags), "access": tags.get("access"),
                    "website": tags.get("website") or tags.get("contact:website"),
                })
            return records, None
        except (httpx.HTTPError, ValueError, KeyError) as exc:
            errors.append(type(exc).__name__)
    return [], "OpenStreetMap Overpass unavailable: " + ", ".join(errors)


def _dedupe(records: list[dict]) -> list[dict]:
    result: list[dict] = []
    for station in records:
        lat, lon = station.get("latitude"), station.get("longitude")
        match = None
        for existing in result:
            try:
                close = _distance_km(float(lat), float(lon), float(existing["latitude"]), float(existing["longitude"])) <= 0.08
            except (TypeError, ValueError):
                close = False
            import re
            def tokens(value):
                return {x for x in re.findall(r"[a-z0-9]+", (value or "").lower()) if len(x) > 2}
            a_name, b_name = station.get("name", ""), existing.get("name", "")
            a_tokens, b_tokens = tokens(a_name), tokens(b_name)
            name_similarity = (len(a_tokens & b_tokens) / max(1, len(a_tokens | b_tokens))) if a_tokens and b_tokens else 0
            same_name_nearby = name_similarity >= 0.65 and close
            if same_name_nearby:
                match = existing
                break
        if not match:
            result.append(station)
            continue
        # Prefer OCM identity and verified connector IDs, but merge connectors from both directories.
        known = {(str(c.get("typeId")), str(c.get("type", "")).lower()) for c in match.get("connections", [])}
        for connection in station.get("connections", []):
            signature = (str(connection.get("typeId")), str(connection.get("type", "")).lower())
            if signature not in known and (connection.get("type") or connection.get("typeId") is not None):
                match.setdefault("connections", []).append(connection)
                known.add(signature)
        match["sources"] = sorted(set(match.get("sources", [match.get("source")]) + [station.get("source")]))
        if not match.get("website") and station.get("website"):
            match["website"] = station["website"]
    for item in result:
        item.setdefault("sources", [item.get("source", "Unknown")])
    return result


async def find_live_chargers(lat: float, lon: float, distance: int = 25) -> dict:
    cache_key = (round(lat, 4), round(lon, 4), distance)
    now = time.time()
    _prune_cache(now)
    cached = _CACHE.get(cache_key)
    if cached and now - cached[0] < _CACHE_TTL:
        return cached[1]
    timeout = httpx.Timeout(35.0, connect=10.0)
    async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
        ocm_task = _fetch_ocm(client, lat, lon, distance)
        osm_task = _fetch_osm(client, lat, lon, distance)
        (ocm_records, ocm_warning), (osm_records, osm_warning) = await asyncio.gather(ocm_task, osm_task)
    merged = _dedupe(ocm_records + osm_records)
    if not merged:
        detail = " ".join(x for x in [ocm_warning, osm_warning] if x)
        if not os.getenv("OCM_API_KEY", "").strip() and not osm_records:
            raise HTTPException(503, detail or "No charger directory source is currently available.")
        if not ocm_records and not osm_records:
            raise HTTPException(502, detail or "Charging directories are temporarily unavailable.")
    merged.sort(key=lambda x: float(x.get("distanceKm") or 1e9))
    sources_used = sorted({s for row in merged for s in row.get("sources", [row.get("source")]) if s})
    payload = {
        "source": " + ".join(sources_used) if sources_used else "No directory source",
        "sources": sources_used,
        "chargers": merged,
        "count": len(merged),
        "targetCount": 100,
        "targetReached": len(merged) >= 100,
        "search": {"latitude": lat, "longitude": lon, "radiusKm": distance},
        "fetchedAt": int(time.time() * 1000),
        "warnings": [x for x in [ocm_warning, osm_warning] if x],
        "dataMeaning": "Public directory listings; listing presence does not confirm current connector availability or operational status.",
        "attribution": {"Open Charge Map": "https://openchargemap.org/", "OpenStreetMap": "https://www.openstreetmap.org/copyright"},
    }
    _prune_cache()
    _CACHE[cache_key] = (time.time(), payload)
    return payload
