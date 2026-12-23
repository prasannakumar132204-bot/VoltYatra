"""Run with:  python -m pytest -q   (from the backend folder)"""
import os
import tempfile

os.environ["VOLTYATRA_DB"] = os.path.join(tempfile.mkdtemp(), "test.db")

from fastapi.testclient import TestClient  # noqa: E402

from app.data import CH_BY_ID, CHARGERS, vehicle  # noqa: E402
from app.energy import energize  # noqa: E402
from app.planner import plan_with_fallback, charge_minutes  # noqa: E402
from app.reliability import crs  # noqa: E402
from app.routing import build_route, yen, path_km  # noqa: E402
from app.main import app  # noqa: E402
from app.live_chargers import _normalise_ocm  # noqa: E402

BASE = {"veh": "nexon45", "from": "CHN", "to": "MDU", "dep": "2026-11-02T07:00", "soc": 90, "minArr": 15,
        "pax": 3, "lug": 20, "ac": True, "style": "normal", "health": 95}


def kwh(path, **ch):
    o = dict(BASE, **ch)
    return energize(build_route(path, o), vehicle(o["veh"]), o)["kwh"]


def test_yen_returns_distinct_paths_shortest_first():
    ps = yen("CHN", "MDU", 3)
    assert len(ps) == 3 and len({tuple(p) for p in ps}) == 3
    assert path_km(ps[0]) <= path_km(ps[1]) <= path_km(ps[2])


def test_highway_consumption_is_realistic():
    r = energize(build_route(["CHN", "CGL", "TDV"], BASE), vehicle("nexon45"), BASE)
    whkm = r["kwh"] / r["total"] * 1000
    assert 110 < whkm < 200, whkm


def test_load_ac_and_speed_raise_energy():
    p = ["CHN", "CGL", "TDV", "VPM", "ULP"]
    assert kwh(p, pax=5) > kwh(p, pax=1)
    assert kwh(p, ac=True) > kwh(p, ac=False)
    assert kwh(p, style="fast") > kwh(p, style="eco")


def test_climb_costs_more_than_descent():
    up = kwh(["BTG", "KDI"], **{"from": "BTG", "to": "KDI"})
    down = kwh(["KDI", "BTG"], **{"from": "KDI", "to": "BTG"})
    assert up > 3 * max(down, 0.1)


def test_dc_charging_slows_above_80():
    a = charge_minutes(40, 60, 50, 43, True)
    b = charge_minutes(80, 100, 50, 43, True)
    assert b > 1.5 * a


def test_recent_fault_lowers_score():
    c = next(x for x in CHARGERS if x["name"] == "Perambalur north fuel station")
    assert crs(c, 10)["score"] < 50 and crs(c, 10)["recentFault"]


def test_plan_has_backups_and_respects_reserve():
    o = BASE
    r = energize(build_route(yen("CHN", "MDU", 1)[0], o), vehicle("nexon45"), o)
    p = plan_with_fallback(r, vehicle("nexon45"), o)
    assert p and p["arrDest"] >= o["minArr"]
    assert all(s["arr"] >= 10 for s in p["stops"])
    assert all(s["bk"] is not None for s in p["stops"])
    assert 0 < p["conf"] <= 1


def test_api_plan_report_and_replan():
    with TestClient(app) as cl:
        js = cl.post("/api/plan", json=BASE).json()
        assert js["routes"] and js["routes"][js["selected"]]["plan"]
        stop = js["routes"][js["selected"]]["plan"]["stops"][0]["charger"]["id"]
        res = cl.post("/api/reports", json={"chargerId": stop, "status": "down", "deviceId": "test-device-1", "hour": 9})
        assert res.status_code == 200 and res.json()["after"] < res.json()["before"]
        again = cl.post("/api/reports", json={"chargerId": stop, "status": "down", "deviceId": "test-device-1"})
        assert again.status_code == 429
        js2 = cl.post("/api/plan", json=BASE).json()
        ids2 = [s["charger"]["id"] for s in js2["routes"][js2["selected"]]["plan"]["stops"]]
        assert stop not in ids2


def test_api_insights_and_meta():
    with TestClient(app) as cl:
        m = cl.get("/api/meta").json()
        assert len(m["vehicles"]) == 7 and len(m["towns"]) == 35
        assert {"nexon45", "nexon35", "punch35", "tiago24", "xuv400", "zsev", "ather450"} == {v["id"] for v in m["vehicles"]}
        js = cl.post("/api/plan", json=BASE).json()
        path = [n["code"] for n in js["routes"][0]["path"]]
        ins = cl.post("/api/insights", json={"trip": BASE, "path": path}).json()
        assert ins["briefing"]["paragraphs"] and 0 < ins["simulation"]["successRate"] <= 1
        assert ins["departures"]["rows"] and ins["whatIf"]["rows"]


def test_infeasible_trip_gives_tip():
    with TestClient(app) as cl:
        js = cl.post("/api/plan", json=dict(BASE, soc=12)).json()
        r = js["routes"][0]
        assert r["plan"] is None and "Leave with at least" in r["tip"]


def test_ledger_and_charger_detail():
    with TestClient(app) as cl:
        lg = cl.get("/api/ledger?hour=10").json()
        assert lg["networks"] and len(lg["chargers"]) == len(CHARGERS)
        d = cl.get("/api/chargers/c13?hour=10").json()
        assert len(d["history"]) == 30 and "score" in d


# ---------- upgrades (v1.1) ----------
import json  # noqa: E402
import math  # noqa: E402
import subprocess  # noqa: E402
import sys  # noqa: E402



def test_ocm_status_update_is_not_mislabelled_as_field_verification():
    row = _normalise_ocm({
        "ID": 123,
        "AddressInfo": {"Title": "Test charging site", "Latitude": 13.08, "Longitude": 80.27},
        "DateLastStatusUpdate": "2026-11-26T06:10:00Z",
        "Connections": [{"ConnectionType": {"ID": 33, "Title": "CCS (Type 2)"}, "PowerKW": 60}],
    }, 13.0827, 80.2707)
    assert row["lastStatusUpdate"] == "2026-11-26T06:10:00Z"
    assert row["lastVerified"] is None
    assert row["connections"][0]["typeId"] == 33



def test_live_charger_endpoint_preserves_source_fetch_timestamp(monkeypatch):
    import app.main as main_module

    async def fake_find_live_chargers(lat, lon, distance):
        return {"source": "Fixture", "chargers": [], "fetchedAt": 123456, "count": 0}

    monkeypatch.setattr(main_module, "find_live_chargers", fake_find_live_chargers)
    with TestClient(app) as client:
        response = client.get("/api/live-chargers?lat=13.08&lon=80.27&distance=25")
    assert response.status_code == 200
    payload = response.json()
    assert payload["fetchedAt"] == 123456
    assert payload["servedAt"] >= payload["fetchedAt"]


def test_live_charger_cache_is_bounded_and_prunes_expired_entries():
    import app.live_chargers as live

    live._CACHE.clear()
    now = 10_000.0
    live._CACHE[(1, 1, 1)] = (now - live._CACHE_TTL - 1, {})
    live._CACHE[(2, 2, 2)] = (now - 1, {})
    live._prune_cache(now)
    assert (1, 1, 1) not in live._CACHE
    assert (2, 2, 2) in live._CACHE

    live._CACHE.clear()
    for index in range(live._CACHE_MAX_ENTRIES):
        live._CACHE[(index, index, 1)] = (now + index, {})
    live._prune_cache(now)
    live._CACHE[("new", "new", 1)] = (now + 999, {})
    assert len(live._CACHE) <= live._CACHE_MAX_ENTRIES
    live._CACHE.clear()


def test_parse_ors_response():
    sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "scripts"))
    from fetch_roads import parse_feature
    js = {"features": [{"geometry": {"coordinates": [[80.27, 13.08, 6.0], [80.1, 12.9, 20.5], [79.98, 12.69, 36.2]]},
                        "properties": {"summary": {"distance": 57340.0}}}]}
    km, pts = parse_feature(js)
    assert abs(km - 57.34) < 1e-6 and pts[0] == [13.08, 80.27, 6.0] and pts[-1][2] == 36.2


def test_real_road_geometry_is_used(tmp_path):
    """Write a curved fake road file and check the engine uses it in a fresh process."""
    from app.data import EDGES, NODES
    roads = {}
    for e in EDGES:
        A, B = NODES[e["a"]], NODES[e["b"]]
        pts = []
        for i in range(41):
            f = i / 40
            bend = 0.04 * math.sin(math.pi * f)
            pts.append([A["lat"] + (B["lat"] - A["lat"]) * f + bend, A["lon"] + (B["lon"] - A["lon"]) * f,
                        A["el"] + (B["el"] - A["el"]) * f])
        roads[f'{e["a"]}-{e["b"]}'] = {"km": e["km"] * 1.08, "coords": pts}
    path = tmp_path / "roads.json"
    path.write_text(json.dumps(roads))
    code = (
        "from fastapi.testclient import TestClient\n"
        "from app.main import app\n"
        "from app.data import EDGES, ROADS_LOADED\n"
        "assert ROADS_LOADED and all('geo' in e for e in EDGES)\n"
        "c = TestClient(app)\n"
        "m = c.get('/api/meta').json()\n"
        "assert m['features']['realRoads'] and len(m['edges'][0]['line']) > 2\n"
        "js = c.post('/api/plan', json={'veh':'nexon45','from':'CHN','to':'MDU','dep':'2026-11-02T07:00','soc':90,"
        "'minArr':15,'pax':3,'lug':20,'ac':True,'style':'normal','health':95}).json()\n"
        "r = js['routes'][js['selected']]\n"
        "assert len(r['line']) > 40 and r['plan'] and r['km'] > 470\n"
        "print('ok')\n"
    )
    env = dict(os.environ, VOLTYATRA_ROADS=str(path), VOLTYATRA_DB=str(tmp_path / "x.db"))
    out = subprocess.run([sys.executable, "-c", code], cwd=os.path.join(os.path.dirname(__file__), ".."),
                         env=env, capture_output=True, text=True, timeout=120)
    assert out.returncode == 0, out.stderr[-2000:]


def test_plan_cache_refreshes_after_report():
    with TestClient(app) as cl:
        trip = dict(BASE, dep="2026-11-03T08:00")
        cl.post("/api/plan", json=trip)
        assert cl.post("/api/plan", json=trip).json()["cached"] is True
        cl.post("/api/reports", json={"chargerId": "c5", "status": "ok", "deviceId": "cache-test-1"})
        assert cl.post("/api/plan", json=trip).json()["cached"] is False


def test_reports_limited_per_network():
    import app.main as m
    old = m.IP_LIMIT
    m.IP_LIMIT = 2
    m._ip_hits.clear()
    try:
        with TestClient(app) as cl:
            codes = [cl.post("/api/reports", json={"chargerId": f"c{i}", "status": "ok", "deviceId": f"ip-test-{i}"}).status_code
                     for i in (20, 21, 22)]
        assert codes == [200, 200, 429]
    finally:
        m.IP_LIMIT = old
        m._ip_hits.clear()


def test_straight_through_insight():
    with TestClient(app) as cl:
        short = dict(BASE, **{"from": "MDU", "to": "VNR"})
        ins = cl.post("/api/insights", json={"trip": short, "path": ["MDU", "VNR"]}).json()
        st = ins["straightThrough"]
        assert st["possible"] and st["needSoc"] < 40
        long = cl.post("/api/insights", json={"trip": BASE, "path": ["CHN", "CGL", "TDV", "VPM", "ULP", "PBL", "TRY", "MLR", "MDU"]}).json()
        assert long["straightThrough"]["possible"] is False and long["straightThrough"]["stopsAtFull"] >= 1


def test_r1_vijayawada_to_visakhapatnam_replan():
    """R1: plan with a backup for every stop, arrival % per stop, and re-plan after a 'Not working' report."""
    body = {"veh": "nexon45", "from": "VJA", "to": "VSP", "dep": "2026-12-19T07:00", "soc": 90, "minArr": 15,
            "pax": 3, "lug": 20, "ac": True, "style": "normal", "health": 95}
    with TestClient(app) as cl:
        j = cl.post("/api/plan", json=body).json()
        rt = j["routes"][j["selected"]]
        stops = rt["plan"]["stops"]
        assert 300 < rt["km"] < 400 and stops
        assert all(s["backup"] and 0 <= s["arr"] <= 100 for s in stops)
        victim = stops[0]["charger"]["id"]
        r = cl.post("/api/reports", json={"chargerId": victim, "status": "down", "deviceId": "r1-test-device"})
        assert r.status_code == 200
        j2 = cl.post("/api/plan", json=body).json()
        rt2 = j2["routes"][j2["selected"]]
        assert victim not in [s["charger"]["id"] for s in rt2["plan"]["stops"]]
