"""Reliability-aware charging-stop planner.

Dijkstra over (charger, battery %) states. Edge cost in minutes:
  drive + detour + charging + 6 min plug-in + (1 - p) * time to reach and use the backup.
A charger is only used as a stop if another charger is reachable from it with 3% to spare.
Trip confidence = product over stops of [1 - (1 - p_stop)(1 - p_backup)].
"""
import heapq
import math

from .data import CHARGERS, vehicle, edge_of
from .energy import e_at, t_at
from .reliability import crs
from .routing import parse_dep

RESERVE = 10  # % kept between stops
PLUG_MIN = 6


def charger_power(ch, veh, info=None):
    slow = 1 - 0.4 * (info["slowFrac"] if info else 0)
    if veh["two"]:
        return 3 * slow if ("LECCS" in ch["conn"] or "15A" in ch["conn"]) else 0
    if "CCS2" in ch["conn"]:
        return min(ch["kw"], veh["dc"]) * slow
    if "Type2" in ch["conn"]:
        return min(ch["kw"], veh["ac"]) * slow
    return 0


def is_dc(ch, veh):
    return (not veh["two"]) and "CCS2" in ch["conn"]


def route_chargers(route, veh, dep_hour):
    path = route["path"]
    out, km = [], 0.0
    node_km = {path[0]: 0.0}
    for a, b in zip(path, path[1:]):
        e = edge_of(a, b)
        fwd = e["a"] == a
        for c in CHARGERS:
            if c["edge"] is e:
                out.append((c, km + (c["frac"] if fwd else 1 - c["frac"]) * e["km"]))
        km += e["km"]
        node_km[b] = km
    for c in CHARGERS:
        if c["node"] and c["node"] in node_km:
            out.append((c, node_km[c["node"]]))
    res = []
    for c, pos in out:
        info = crs(c, math.floor(dep_hour + t_at(route, pos)))
        pw = charger_power(c, veh, info)
        if pw > 0 and not info["recentFault"]:
            res.append({"c": c, "pos": pos, "info": info, "p": info["p"], "power": pw})
    res.sort(key=lambda x: x["pos"])
    return res


def charge_minutes(frm, to, power, cap, dc):
    minutes = 0.0
    s = math.floor(frm)
    while s < math.ceil(to):
        lo, hi = max(s, frm), min(s + 1, to)
        if hi > lo:
            taper = (1 if s < 80 else 1 - 0.7 * (s - 80) / 20) if dc else (1 if s < 95 else 0.6)
            minutes += (cap * (hi - lo) / 100 / 0.92) / (power * taper) * 60
        s += 1
    return minutes


def plan(route, veh, o, require_backup=True):
    dep = parse_dep(o["dep"])
    dep_hour = dep.hour + dep.minute / 60
    cap = veh["kwh"] * o["health"] / 100
    avg = route["kwh"] / route["total"]
    allc = route_chargers(route, veh, dep_hour)
    cands = [x for x in allc if 0.5 < x["pos"] < route["total"] - 0.5]

    def need(a, b):
        if b >= a:
            return max(0.02 * (b - a) * avg, e_at(route, b) - e_at(route, a))
        return avg * 1.1 * (a - b)

    for x in cands:
        bks = []
        for y in allc:
            if y["c"] is x["c"] or abs(y["pos"] - x["pos"]) > 60:
                continue
            bks.append({"y": y, "e": need(x["pos"], y["pos"]) + avg * (x["c"]["det"] + y["c"]["det"]), "dist": abs(y["pos"] - x["pos"])})
        bks.sort(key=lambda b: (-b["y"]["p"], b["dist"]))
        x["backups"] = bks

    N = len(cands)
    DEST = N
    dist, prev = {}, {}
    start = (-1, float(o["soc"]))
    dist[start] = 0.0
    heap = [(0.0, -1, float(o["soc"]))]
    best = None
    iters = 0
    while heap and iters < 80000:
        iters += 1
        c, i, s = heapq.heappop(heap)
        if c > dist.get((i, s), math.inf):
            continue
        if i == DEST:
            best = (i, s)
            break
        pos = 0.0 if i < 0 else cands[i]["pos"]
        avail = (s - RESERVE) / 100 * cap
        exit_energy = avg * cands[i]["c"]["det"] if i >= 0 else 0
        eD = e_at(route, route["total"]) - e_at(route, pos) + exit_energy
        arr = s - eD / cap * 100
        if arr >= max(RESERVE, o["minArr"]):
            key = (DEST, round(arr, 1))
            nc = c + (t_at(route, route["total"]) - t_at(route, pos)) * 60
            if nc < dist.get(key, math.inf):
                dist[key] = nc
                prev[key] = {"from": (i, s), "arr": arr}
                heapq.heappush(heap, (nc, DEST, round(arr, 1)))
        for j in range(i + 1 if i >= 0 else 0, N):
            x = cands[j]
            e = e_at(route, x["pos"]) - e_at(route, pos) + avg * x["c"]["det"] + exit_energy
            if e > avail:
                continue
            arr = s - e / cap * 100
            if arr < RESERVE:
                continue
            bk = next((b for b in x["backups"] if arr - b["e"] / cap * 100 >= 3), None)
            if require_backup and not bk:
                continue
            drive = (t_at(route, x["pos"]) - t_at(route, pos)) * 60 + x["c"]["det"] * 2 / 30 * 60
            tfb = (bk["dist"] / 50 * 60 + 15) if bk else 90
            risk = (1 - x["p"]) * tfb
            t = min(100, math.ceil((arr + 1) / 5) * 5)
            while t <= 100:
                if t > arr:
                    cm = charge_minutes(arr, t, x["power"], cap, is_dc(x["c"], veh))
                    nc = c + drive + cm + risk + PLUG_MIN
                    key = (j, float(t))
                    if nc < dist.get(key, math.inf):
                        dist[key] = nc
                        prev[key] = {"from": (i, s), "arr": arr, "bk": bk, "cm": cm, "risk": risk}
                        heapq.heappush(heap, (nc, j, float(t)))
                t += 5
    if not best:
        return None

    chain, key = [], best
    while key in prev:
        pr = prev[key]
        chain.insert(0, (key, pr))
        key = pr["from"]
    stops, arr_dest = [], None
    for (i, s), pr in chain:
        if i == DEST:
            arr_dest = pr["arr"]
            continue
        x = cands[i]
        kwh = (s - pr["arr"]) / 100 * cap / 0.92
        bk = pr["bk"]
        stops.append({
            "x": x, "c": x["c"], "pos": x["pos"], "arr": pr["arr"], "dep": s, "cm": pr["cm"], "kwh": kwh,
            "cost": kwh * x["c"]["price"], "p": x["p"], "info": x["info"], "risk": pr["risk"],
            "bk": ({"c": bk["y"]["c"], "p": bk["y"]["p"], "info": bk["y"]["info"], "pos": bk["y"]["pos"],
                    "dist": bk["dist"], "e": bk["e"]} if bk else None),
        })
    drive_min = route["hours"] * 60 + sum(st["c"]["det"] * 2 / 30 * 60 for st in stops)
    charge_min = sum(st["cm"] for st in stops) + PLUG_MIN * len(stops)
    conf = 1.0
    for st in stops:
        conf *= 1 - (1 - st["p"]) * (1 - (st["bk"]["p"] if st["bk"] else 0))
    for idx, st in enumerate(stops):
        prev_pos = stops[idx - 1]["pos"] if idx else 0
        alts = [y for y in cands if y["c"] is not st["c"] and y["pos"] > prev_pos
                and abs(y["pos"] - st["pos"]) <= 35 and y["p"] < st["p"] - 0.12]
        st["skipped"] = min(alts, key=lambda y: y["p"]) if alts else None
    return {"stops": stops, "arrDest": arr_dest, "driveMin": drive_min, "chargeMin": charge_min,
            "totalMin": drive_min + charge_min, "expectedMin": dist[best], "conf": conf, "capK": cap,
            "all": allc, "cost": sum(st["cost"] for st in stops), "kwhCharged": sum(st["kwh"] for st in stops),
            "warning": None}


def plan_with_fallback(route, veh, o):
    p = plan(route, veh, o, True)
    if p:
        return p
    q = plan(route, veh, o, False)
    if q:
        q["warning"] = ("No backup charger in range for at least one stop. "
                        "Leave with a fuller battery or choose another route.")
    return q


def soc_series(route, p, o, step_km=2.0):
    """Battery % along the route as [km, soc, uncertainty] points, plus elevation as [km, m]."""
    veh = vehicle(o["veh"])
    cap = veh["kwh"] * o["health"] / 100
    stops = p["stops"] if p else []
    pts = []
    soc, since, last_e, si = float(o["soc"]), 0.0, 0.0, 0
    xs = []
    x = 0.0
    while x < route["total"]:
        xs.append(x)
        x += step_km
    xs.append(route["total"])
    for x in xs:
        while si < len(stops) and stops[si]["pos"] <= x:
            st = stops[si]
            e = e_at(route, st["pos"]) - last_e
            soc -= e / cap * 100
            since += abs(e)
            pts.append([round(st["pos"], 2), round(soc, 2), round(since * 0.06 / cap * 100, 2)])
            soc, since, last_e = st["dep"], 0.0, e_at(route, st["pos"])
            pts.append([round(st["pos"], 2), round(soc, 2), 0.0])
            si += 1
        e = e_at(route, x) - last_e
        s2 = soc - e / cap * 100
        sn = since + abs(e)
        pts.append([round(x, 2), round(s2, 2), round(sn * 0.06 / cap * 100, 2)])
        soc, since, last_e = s2, sn, e_at(route, x)
    elev = [[0.0, round(route["segs"][0]["z0"], 1)]] if route["segs"] else []
    for sg in route["segs"]:
        elev.append([round(sg["km0"] + sg["len"], 2), round(sg["z1"], 1)])
    if len(elev) > 400:
        k = math.ceil(len(elev) / 400)
        elev = elev[::k] + [elev[-1]]
    return {"soc": pts, "elev": elev}
