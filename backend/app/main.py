"""VoltYatra API.

Run locally:  uvicorn app.main:app --reload --port 8001
Docs:         http://localhost:8001/docs
"""
import os
import base64
import binascii
import secrets
import time
from pathlib import Path
from typing import Literal, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Header, Request, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

load_dotenv()

from . import cache, db, gemini, weather  # noqa: E402
from .live_chargers import find_live_chargers
from .data import CHARGERS, CH_BY_ID, DEMOS, EDGES, NETS, NODES, ROADS_LOADED, SITES, VEHICLES, edge_line, vehicle  # noqa: E402
from .energy import energize, t_at  # noqa: E402
from .insights import departures, rule_briefing, simulate, straight_through, what_if  # noqa: E402
from .planner import plan_with_fallback, route_chargers, soc_series, RESERVE, PLUG_MIN  # noqa: E402
from .reliability import all_reports, crs, history  # noqa: E402
from .routing import build_route, parse_dep, path_km, route_line, route_name, yen  # noqa: E402
from .energy import e_at  # noqa: E402
from .r2 import router as r2_router  # noqa: E402

from collections import deque
from contextlib import asynccontextmanager


@asynccontextmanager
async def lifespan(_app):
    db.load_cache()
    yield


app = FastAPI(title="VoltYatra API", version="1.3.0", lifespan=lifespan,
              description="Reliability-aware EV route and energy engine for India (demo network: Tamil Nadu).")
app.include_router(r2_router)
from .security import router as security_router, identity
app.include_router(security_router)

origins = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["*"], allow_headers=["*"])


# ---------- request models ----------
class TripOptions(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    veh: str = "nexon45"
    from_: str = Field("CHN", alias="from")
    to: str = "MDU"
    dep: str = "2026-11-01T07:00"
    soc: float = Field(90, ge=5, le=100)
    minArr: float = Field(15, ge=5, le=50)
    pax: int = Field(1, ge=1, le=7)
    lug: float = Field(0, ge=0, le=300)
    ac: bool = True
    style: Literal["eco", "normal", "fast"] = "normal"
    health: float = Field(95, ge=60, le=100)

    def opts(self):
        d = self.model_dump()
        d["from"] = d.pop("from_")
        return d


class InsightsRequest(BaseModel):
    trip: TripOptions
    path: list[str]


class EdgeTelemetryIn(BaseModel):
    station_id: str = Field(min_length=1, max_length=80)
    station_name: str = Field(min_length=1, max_length=120)
    node_id: str = Field(min_length=1, max_length=80)
    led_state: Literal["green", "amber", "red", "unknown"]
    fault_code: Optional[str] = Field(default=None, max_length=120)
    queue_count: int = Field(default=0, ge=0, le=500)
    solar_share_pct: Optional[float] = Field(default=None, ge=0, le=100)
    note: Optional[str] = Field(default=None, max_length=500)


class ReportIn(BaseModel):
    chargerId: str
    status: Literal["ok", "slow", "down", "occ"]
    deviceId: str = Field(min_length=6, max_length=64)
    hour: Optional[int] = Field(None, ge=0, le=23)
    description: str = Field("", max_length=1000)
    photo: Optional[str] = Field(None, max_length=2800000)


# ---------- serializers ----------
def score_out(info):
    return {k: info[k] for k in ("score", "band", "bandName", "conf", "pWork", "pFree", "recentFault")} | {
        "lastOk": int(info["lastOk"] * 1000) if info["lastOk"] else None}


def charger_out(c, info):
    return {"id": c["id"], "name": c["name"], "net": c["net"], "netName": NETS[c["net"]]["n"],
            "netKind": NETS[c["net"]]["kind"], "site": c["site"], "siteName": SITES[c["site"]]["n"],
            "kw": c["kw"], "conn": c["conn"], "price": c["price"], "lat": c["lat"], "lon": c["lon"],
            "place": c["place"], "source": "simulated demo", "score": score_out(info)}


def plan_out(route, p, o):
    if not p:
        return None
    stops, t, last = [], 0.0, 0.0
    for st in p["stops"]:
        t += (t_at(route, st["pos"]) - t_at(route, last)) * 60 + st["c"]["det"] * 2 / 30 * 60
        arrive = t
        t += st["cm"] + PLUG_MIN
        last = st["pos"]
        stops.append({
            "charger": charger_out(st["c"], st["info"]), "pos": st["pos"], "arr": st["arr"], "dep": st["dep"],
            "chargeMin": st["cm"], "stopMin": st["cm"] + PLUG_MIN, "kwh": st["kwh"], "cost": st["cost"],
            "power": st["x"]["power"], "arriveMin": arrive, "departMin": t,
            "backup": ({"charger": charger_out(st["bk"]["c"], st["bk"]["info"]), "pos": st["bk"]["pos"],
                        "dist": st["bk"]["dist"], "arrivalSoc": round(st["arr"] - st["bk"]["e"] / p["capK"] * 100, 2), "ahead": st["bk"]["pos"] > st["pos"]} if st["bk"] else None),
            "skipped": ({"charger": charger_out(st["skipped"]["c"], st["skipped"]["info"]), "pos": st["skipped"]["pos"]}
                        if st.get("skipped") else None),
        })
    t += (t_at(route, route["total"]) - t_at(route, last)) * 60
    return {"stops": stops, "arrDest": p["arrDest"], "driveMin": p["driveMin"], "chargeMin": p["chargeMin"],
            "totalMin": p["totalMin"], "destMin": t, "conf": p["conf"], "cost": p["cost"],
            "kwhCharged": p["kwhCharged"], "warning": p["warning"],
            "chargersOnRoute": [x["c"]["id"] for x in p["all"]]}


def infeasible_tip(route, o):
    veh = vehicle(o["veh"])
    dep = parse_dep(o["dep"])
    firsts = [x for x in route_chargers(route, veh, dep.hour) if x["pos"] > 0]
    if not firsts:
        return "There is no compatible charger on this route. Try another vehicle or route."
    f = firsts[0]
    cap = veh["kwh"] * o["health"] / 100
    need = min(100, -(-((e_at(route, f["pos"]) + RESERVE / 100 * cap) / cap * 100) // 1))
    return (f"The first usable charger, {f['c']['name']}, is {round(f['pos'])} km away. "
            f"Leave with at least {int(need)}% to reach it with the {RESERVE}% safety reserve.")


# ---------- endpoints ----------
@app.get("/api/health")
def health():
    """Operational health check. Feature flags describe configuration, not uptime guarantees."""
    return {
        "ok": True,
        "version": app.version,
        "reports": db.count_reports(),
        "gemini": gemini.enabled(),
        "liveWeather": weather.live_enabled(),
        "realRoads": ROADS_LOADED,
        "liveChargers": bool(os.getenv("OCM_API_KEY")),
        "database": "sqlite",
        "environment": os.getenv("APP_ENV", "development"),
    }


@app.get("/api/meta")
def meta():
    return {
        "vehicles": [{k: v[k] for k in ("id", "n", "kwh", "dc", "ac", "two", "conn")} for v in VEHICLES],
        "towns": [{"code": k, "name": v["n"], "lat": v["lat"], "lon": v["lon"], "city": bool(v.get("city"))} for k, v in NODES.items()],
        "edges": [{"a": e["a"], "b": e["b"], "km": e["km"], "type": e["type"], "line": edge_line(e, max_points=60)} for e in EDGES],
        "networks": [{"code": k, "name": v["n"], "kind": v["kind"]} for k, v in NETS.items()],
        "demos": DEMOS,
        "features": {"gemini": gemini.enabled(), "liveWeather": weather.live_enabled(), "realRoads": ROADS_LOADED, "liveChargers": bool(os.getenv("OCM_API_KEY"))},
        "reserve": RESERVE,
    }


@app.post("/api/plan")
def plan_trip(trip: TripOptions):
    o = trip.opts()
    if o["from"] not in NODES or o["to"] not in NODES:
        raise HTTPException(400, "Unknown town code.")
    if o["from"] == o["to"]:
        raise HTTPException(400, "Start and destination are the same.")
    if o["veh"] not in {v["id"] for v in VEHICLES}:
        raise HTTPException(400, "Unknown vehicle.")
    t0 = time.perf_counter()
    ck = cache.key("plan", o)
    hit = cache.get(ck)
    if hit:
        return hit | {"ms": round((time.perf_counter() - t0) * 1000), "cached": True}
    veh = vehicle(o["veh"])
    paths = yen(o["from"], o["to"], 4)
    if not paths:
        raise HTTPException(404, "No road found between these towns.")
    shortest = path_km(paths[0])
    keep = [p for p in paths if path_km(p) <= shortest * 1.4][:3]
    routes = []
    for path in keep:
        r = energize(build_route(path, o), veh, o)
        p = plan_with_fallback(r, veh, o)
        routes.append((r, p))

    def rank(rp):
        p = rp[1]
        return p["totalMin"] + (1 - p["conf"]) * 240 + (120 if p["warning"] else 0) if p else 1e9

    best = min(range(len(routes)), key=lambda i: rank(routes[i]))
    out = []
    for i, (r, p) in enumerate(routes):
        out.append({
            "index": i, "name": route_name(r["path"], keep),
            "path": [{"code": n, "name": NODES[n]["n"], "lat": NODES[n]["lat"], "lon": NODES[n]["lon"]} for n in r["path"]],
            "line": route_line(r["path"]),
            "km": r["total"], "kwh": r["kwh"], "hours": r["hours"], "climb": r["climb"],
            "parts": r["parts"], "recommended": i == best and p is not None,
            "plan": plan_out(r, p, o), "tip": None if p else infeasible_tip(r, o),
            "series": soc_series(r, p, o),
        })
    res = {"routes": out, "selected": best, "realRoads": ROADS_LOADED}
    cache.put(ck, res)
    return res | {"ms": round((time.perf_counter() - t0) * 1000), "cached": False}


@app.post("/api/insights")
def trip_insights(req: InsightsRequest):
    o = req.trip.opts()
    if any(n not in NODES for n in req.path) or len(req.path) < 2:
        raise HTTPException(400, "Invalid path.")
    ck = cache.key("insights", o, req.path)
    hit = cache.get(ck)
    if hit:
        return hit
    veh = vehicle(o["veh"])
    r = energize(build_route(req.path, o), veh, o)
    p = plan_with_fallback(r, veh, o)
    if not p:
        return cache.put(ck, {"briefing": None, "simulation": None, "departures": departures(req.path, o),
                              "whatIf": what_if(r, o), "straightThrough": None})
    facts = gemini.plan_facts(r, p, o, veh["n"], NODES[o["from"]]["n"], NODES[o["to"]]["n"])
    ai = gemini.briefing(facts) if gemini.enabled() else None
    brief = ({"source": "gemini", "paragraphs": [ai["summary"]] + ai["warnings"] + ai["tips"]} if ai
             else {"source": "builtin", "paragraphs": rule_briefing(r, p, o)})
    return cache.put(ck, {"briefing": brief, "simulation": simulate(r, p, o), "departures": departures(req.path, o),
                          "whatIf": what_if(r, o), "straightThrough": straight_through(r, p, o)})


@app.get("/api/chargers")
def chargers(hour: Optional[int] = None):
    h = hour if hour is not None else time.localtime().tm_hour
    return [charger_out(c, crs(c, h)) | {"reports30": _reports30(c)} for c in CHARGERS]


def _reports30(c):
    now = time.time()
    return sum(1 for r in all_reports(c) if now - r["t"] < 30 * 86400)


@app.get("/api/chargers/{cid}")
def charger_detail(cid: str, hour: Optional[int] = None):
    c = CH_BY_ID.get(cid)
    if not c:
        raise HTTPException(404, "Charger not found.")
    h = hour if hour is not None else time.localtime().tm_hour
    return charger_out(c, crs(c, h)) | {"history": history(c), "hour": h, "reports30": _reports30(c)}


@app.get("/api/ledger")
def ledger(hour: Optional[int] = None):
    rows = chargers(hour)
    nets = []
    for k, v in NETS.items():
        rs = [r for r in rows if r["net"] == k]
        if rs:
            nets.append({"code": k, "name": v["n"], "count": len(rs), "avg": sum(r["score"]["score"] for r in rs) / len(rs)})
    return {"networks": nets, "chargers": rows}


IP_LIMIT = int(os.getenv("REPORTS_PER_IP_PER_HOUR", "30"))
_ip_hits = {}


def _ip_allowed(ip):
    now = time.time()
    q = _ip_hits.setdefault(ip, deque())
    while q and now - q[0] > 3600:
        q.popleft()
    if len(q) >= IP_LIMIT:
        return False
    q.append(now)
    return True


@app.post("/api/reports")
def add_report(rep: ReportIn, request: Request):
    actor = identity(request, ("driver", "operator", "admin"), demo=True)
    if actor["username"] != "demo":
        rep.deviceId = "account:" + actor["username"]
    c = CH_BY_ID.get(rep.chargerId)
    if not c:
        raise HTTPException(404, "Charger not found.")
    ip = request.client.host if request.client else "unknown"
    if not _ip_allowed(ip):
        raise HTTPException(429, "Too many reports from this network in the last hour. Please try again later.")
    if db.recent_from_device(c["id"], rep.deviceId):
        raise HTTPException(429, "You already reported this charger in the last 30 minutes.")
    h = rep.hour if rep.hour is not None else time.localtime().tm_hour
    before = crs(c, h)["score"]
    photo = photo_type = None
    if rep.photo:
        try:
            photo = base64.b64decode(rep.photo, validate=True)
        except (ValueError, binascii.Error):
            raise HTTPException(422, "Invalid photo encoding.")
        if len(photo) > 2 * 1024 * 1024:
            raise HTTPException(413, "Photo exceeds 2 MiB.")
        try:
            from PIL import Image
            from io import BytesIO
            with Image.open(BytesIO(photo)) as im:
                if im.format not in ("JPEG", "PNG") or im.width * im.height > 12000000:
                    raise ValueError("Unsupported image")
                im.load()
                im.thumbnail((1600,1600))
                out = BytesIO()
                im.convert("RGB").save(out, format="JPEG", quality=85)
                photo = out.getvalue()
                photo_type = "image/jpeg"
        except Exception:
            raise HTTPException(422, "Invalid or unsupported image.")
    db.add_report(c["id"], rep.status, rep.deviceId, rep.description, photo, photo_type)
    after = crs(c, h)
    return {"before": before, "after": after["score"], "score": score_out(after)}


@app.delete("/api/reports")
def reset_reports(x_admin_token: Optional[str] = Header(None)):
    token = os.getenv("ADMIN_TOKEN")
    if not token or not secrets.compare_digest(x_admin_token or "", token):
        raise HTTPException(403, "Admin token required.")
    db.clear_reports()
    return {"ok": True}

@app.get("/api/live-chargers")
async def live_chargers(
    lat: float = Query(..., ge=-90, le=90, description="Latitude of the search centre"),
    lon: float = Query(..., ge=-180, le=180, description="Longitude of the search centre"),
    distance: int = Query(25, ge=1, le=100, description="Search radius in kilometres"),
):
    """
    Find public charging locations near a coordinate.

    External charger directories provide location and reported status, not
    guaranteed real-time connector availability.
    """
    try:
        result = await find_live_chargers(lat, lon, distance)
    except HTTPException:
        raise
    except Exception as exc:
        print(f"[LIVE CHARGERS ERROR] {type(exc).__name__}: {exc}", flush=True)
        raise HTTPException(
            status_code=502,
            detail="Live charger provider is temporarily unavailable. Please retry.",
        ) from exc

    # Backward-compatible response: keep the existing source and chargers keys.
    if isinstance(result, dict):
        response = dict(result)
        chargers_data = response.get("chargers", [])
        response.setdefault("source", "Open Charge Map")
        response.setdefault("chargers", [])
    elif isinstance(result, list):
        chargers_data = result
        response = {"source": "Open Charge Map", "chargers": result}
    else:
        chargers_data = []
        response = {
            "source": "Open Charge Map",
            "chargers": [],
            "warning": "The provider returned an unexpected response format.",
        }

    response["count"] = len(chargers_data) if isinstance(chargers_data, list) else 0
    response["search"] = {"latitude": lat, "longitude": lon, "radiusKm": distance}
    # Preserve the provider-fetch timestamp when the aggregator served a cache entry.
    # servedAt is this API response time; fetchedAt remains the source-data fetch time.
    response.setdefault("fetchedAt", int(time.time() * 1000))
    response["servedAt"] = int(time.time() * 1000)
    response["dataMeaning"] = (
        "Charging-location directory data; reported operational status does not "
        "confirm that a connector is available right now."
    )
    return response


@app.get("/api/live-chargers/status")
def live_chargers_status():
    """Diagnostic endpoint for the live charger integration."""
    return {
        "enabled": bool(os.getenv("OCM_API_KEY")),
        "providers": ["Open Charge Map", "OpenStreetMap / Overpass"],
        "endpoint": "/api/live-chargers",
        "targetUniqueLocations": 100,
        "osmEnabled": os.getenv("OSM_OVERPASS_ENABLED", "true").lower() in {"1", "true", "yes", "on"},
        "note": "Aggregated public directory listings are not real-time hardware availability telemetry.",
    }


@app.post("/api/edge/telemetry")
def submit_edge_telemetry(payload: EdgeTelemetryIn, request: Request):
    """Accept a station-mounted phone's observed LED/display/queue telemetry.

    The current prototype stores operator-confirmed observations; it does not
    claim automatic optical fault recognition or electrical measurement.
    """
    if os.getenv("AUTH_REQUIRED", "false").lower() == "true" or request.headers.get("authorization"):
        identity(request, ("operator", "admin"))
    row = db.add_edge_telemetry(payload.model_dump())
    return {"ok": True, "observation": row,
            "health": "fault" if payload.led_state == "red" else "warning" if payload.led_state == "amber" else "normal" if payload.led_state == "green" else "unknown"}


@app.get("/api/edge/telemetry")
def get_edge_telemetry(limit: int = Query(100, ge=1, le=500)):
    rows = db.list_edge_telemetry(limit)
    latest = {}
    for row in rows:
        latest.setdefault(row["station_id"], row)
    stations = list(latest.values())
    return {
        "observations": rows,
        "stations": stations,
        "summary": {
            "stations": len(stations),
            "faults": sum(1 for x in stations if x["led_state"] == "red"),
            "warnings": sum(1 for x in stations if x["led_state"] == "amber"),
            "repurposed_nodes": len({x["node_id"] for x in rows}),
            "solar_share_known": sum(1 for x in stations if x["solar_share_pct"] is not None),
        },
        "dataMeaning": "Phone-reported observations. LED state is not an electrical safety certification; solar share is operator-provided, not independently metered.",
    }


# ---------- serve the built frontend (single-service deploy) ----------
DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str):
        f = DIST / full_path
        if full_path and f.is_file():
            return FileResponse(f)
        return FileResponse(DIST / "index.html")
