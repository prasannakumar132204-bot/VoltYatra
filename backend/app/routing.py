"""Road graph search and route building (1 km segments with elevation, speed and temperature)."""
import math
from datetime import datetime

from .data import NODES, ADJ, ROAD, edge_of, geo_point, vehicle
from . import weather


def dijkstra(src, dst, ban_edges=frozenset(), ban_nodes=frozenset()):
    dist = {k: math.inf for k in NODES}
    prev, done = {}, set()
    dist[src] = 0
    while True:
        u, best = None, math.inf
        for k, d in dist.items():
            if k not in done and d < best:
                u, best = k, d
        if u is None:
            return None
        if u == dst:
            break
        done.add(u)
        for to, e in ADJ[u]:
            if to in ban_nodes or e["i"] in ban_edges:
                continue
            nd = dist[u] + e["km"]
            if nd < dist[to]:
                dist[to], prev[to] = nd, u
    path = [dst]
    while path[0] != src:
        path.insert(0, prev[path[0]])
    return path


def path_km(p):
    return sum(edge_of(a, b)["km"] for a, b in zip(p, p[1:]))


def yen(src, dst, k=3):
    """Yen's algorithm: k shortest simple paths."""
    first = dijkstra(src, dst)
    if not first:
        return []
    A, B = [first], []
    for _ in range(1, k):
        last = A[-1]
        for i in range(len(last) - 1):
            spur, root = last[i], last[: i + 1]
            ban_e = set()
            for p in A:
                if len(p) > i + 1 and p[: i + 1] == root:
                    ban_e.add(edge_of(p[i], p[i + 1])["i"])
            sp = dijkstra(spur, dst, frozenset(ban_e), frozenset(root[:-1]))
            if sp:
                total = root[:-1] + sp
                if total not in A and total not in B:
                    B.append(total)
        if not B:
            break
        B.sort(key=path_km)
        A.append(B.pop(0))
    return A


def elev_at(e, fa):
    """Elevation at fraction fa along edge e (in its stored a -> b orientation)."""
    if "geo" in e:
        return geo_point(e, fa)[2]
    A, B = NODES[e["a"]]["el"], NODES[e["b"]]["el"]
    if e["type"] == "ghat":
        s = fa * fa * (3 - 2 * fa)
        return A + (B - A) * s + 18 * math.sin(fa * math.pi * 9)
    wig = 14 * math.sin(fa * e["km"] / 6 + e["i"]) + 9 * math.sin(fa * e["km"] / 2.1 + e["i"] * 1.7)
    return A + (B - A) * fa + math.sin(fa * math.pi) * wig * min(1, e["km"] / 40)


def parse_dep(dep):
    try:
        return datetime.fromisoformat(dep)
    except Exception:
        return datetime.now().replace(hour=7, minute=0, second=0, microsecond=0)


def build_route(path, o):
    dep = parse_dep(o["dep"])
    month, hour = dep.month - 1, dep.hour + dep.minute / 60
    veh = vehicle(o["veh"])
    cap = {"eco": 70, "fast": 100}.get(o["style"], 85)
    live = weather.live_enabled()
    node_temps = {}
    if live:
        for n in path:
            node_temps[n] = weather.live_hourly(NODES[n]["lat"], NODES[n]["lon"], dep)
    segs, km = [], 0.0
    for a, b in zip(path, path[1:]):
        e = edge_of(a, b)
        fwd = e["a"] == a
        n = max(1, round(e["km"]))
        L = e["km"] / n
        for j in range(n):
            f0, f1 = j / n, (j + 1) / n
            fa0, fa1 = (f0, f1) if fwd else (1 - f0, 1 - f1)
            z0, z1 = elev_at(e, fa0), elev_at(e, fa1)
            dA, dB = f0 * e["km"], (1 - f1) * e["km"]
            near_city = (NODES[a].get("city") and dA < 12) or (NODES[b].get("city") and dB < 12)
            hh = hour % 24
            peak = (8 <= hh < 11) or (17 <= hh < 21)
            v = min(ROAD[e["type"]]["v"], cap if e["type"] in ("exp", "nh") else 99)
            if veh["two"]:
                v = min(v, 65)
            stops = 0.25 if e["type"] == "ghat" else 0.04
            if near_city:
                v *= 0.45 if peak else 0.72
                stops = 1.1 if peak else 0.4
            zm = (z0 + z1) / 2
            near_node = a if f0 < 0.5 else b
            T = None
            temps = node_temps.get(near_node)
            if temps and int(hh) in temps:
                T = temps[int(hh)] - 6.5 * (zm - NODES[near_node]["el"]) / 1000
            if T is None:
                T = weather.climate_temp(month, hh, zm)
            segs.append({"km0": km, "len": L, "z0": z0, "z1": z1, "type": e["type"], "v": v, "stops": stops,
                         "T": T, "hour": hh, "nearCity": bool(near_city), "peak": peak})
            km += L
            hour += L / v
    return {"path": path, "segs": segs, "total": km}


def route_line(path, max_points=900):
    """Road shape of a whole route as [[lat, lon], ...]."""
    from .data import edge_line
    pts = []
    for a, b in zip(path, path[1:]):
        e = edge_of(a, b)
        seg = edge_line(e, forward=(e["a"] == a))
        pts.extend(seg if not pts else seg[1:])
    if len(pts) > max_points:
        k = math.ceil(len(pts) / max_points)
        pts = pts[::k] + [pts[-1]]
    return pts


def route_name(path, others):
    mid = path[1:-1]
    if not mid:
        return "Direct"
    uniq = [n for n in mid if any(o is not path and n not in o for o in others)]
    pick = uniq or mid
    if len(pick) > 2:
        pick = [pick[len(pick) // 3], pick[2 * len(pick) // 3]]
    return "via " + " and ".join(NODES[n]["n"] for n in pick)
