"""Trip insights: briefing text, stranding simulation, best departure time, what-if comparisons."""
import random

from .data import NODES, vehicle
from .energy import energize, e_at
from .planner import plan_with_fallback
from .routing import build_route, parse_dep


def rule_briefing(route, p, o):
    """Plain-language summary built only from plan data. Also the fallback when Gemini is unavailable."""
    veh = vehicle(o["veh"])
    to = NODES[o["to"]]["n"]
    out = []
    stops = p["stops"]
    if not stops:
        out.append(f"You can drive straight through and arrive with about {round(p['arrDest'])}%. No charging stop is needed.")
    else:
        names = ", then ".join(f"{s['c']['name']} (score {s['info']['score']})" for s in stops)
        n = "one stop" if len(stops) == 1 else f"{len(stops)} stops"
        out.append(f"Plan {n}: {names}. You should reach {to} with about {round(p['arrDest'])}%.")
    weak = [s for s in stops if s["info"]["band"] != "good"]
    if weak:
        w = weak[0]
        bk = w["bk"]["c"]["name"] if w["bk"] else "not available"
        out.append(f"{w['c']['name']} is less certain ({w['info']['conf'].lower()} confidence). "
                   f"Check its status before you reach it; the backup is {bk}.")
    if route["climb"] > 600:
        out.append(f"The route climbs about {round(route['climb'])} m in total. The battery drops faster on the climb "
                   f"and recovers a little on the way down.")
    share = route["parts"]["ac"] / route["kwh"] if route["kwh"] else 0
    if o.get("ac") and not veh["two"] and share > 0.08:
        out.append(f"Air conditioning uses about {route['parts']['ac']:.1f} kWh on this trip ({round(share * 100)}% of the energy). "
                   f"Pre-cooling while plugged in saves some of it.")
    peak_km = sum(s["len"] for s in route["segs"] if s["nearCity"] and s["peak"])
    if peak_km > 5:
        out.append(f"About {round(peak_km)} km runs through city traffic at peak hours, which costs time and battery.")
    sk = next((s for s in stops if s.get("skipped")), None)
    if sk:
        extra = " and it was reported not working in the last day" if sk["skipped"]["info"]["recentFault"] else ""
        out.append(f"The planner skipped {sk['skipped']['c']['name']} because its score is {sk['skipped']['info']['score']}{extra}.")
    return out


def simulate(route, p, o, runs=1500, seed=99):
    rnd = random.Random(seed)
    cap = p["capK"]
    ok = bk_used = 0
    arrivals = []
    for _ in range(runs):
        f = 1 + rnd.gauss(0, 0.06)
        soc, pos, fail = float(o["soc"]), 0.0, False
        for st in p["stops"]:
            soc -= (e_at(route, st["pos"]) - e_at(route, pos)) * f * (1 + rnd.gauss(0, 0.02)) / cap * 100
            pos = st["pos"]
            if soc < 0:
                fail = True
                break
            if rnd.random() < st["p"]:
                soc = max(soc, st["dep"])
                continue
            if not st["bk"]:
                fail = True
                break
            soc -= st["bk"]["e"] * f / cap * 100
            if soc < 0:
                fail = True
                break
            if rnd.random() < st["bk"]["p"]:
                bk_used += 1
                soc = max(soc, st["dep"])
                pos = st["bk"]["pos"]
            else:
                fail = True
                break
        if not fail:
            soc -= (e_at(route, route["total"]) - e_at(route, pos)) * f / cap * 100
            if soc >= 0:
                ok += 1
                arrivals.append(soc)
    arrivals.sort()

    def q(x):
        return arrivals[int(x * (len(arrivals) - 1))] if arrivals else 0

    lo = max(0, int(q(0) // 5 * 5))
    hi = int(-(-q(1) // 5) * 5 + 5)
    bins = []
    b = lo
    while b < hi:
        bins.append(sum(1 for v in arrivals if b <= v < b + 2.5))
        b += 2.5
    return {"runs": runs, "successRate": ok / runs, "p10": q(0.1), "p90": q(0.9),
            "backupUsedRate": bk_used / runs, "hist": {"lo": lo, "hi": hi, "bins": bins}}


def departures(path, o, hours=(5, 7, 9, 11, 13, 15, 17, 19, 21)):
    veh = vehicle(o["veh"])
    base = parse_dep(o["dep"])
    rows = []
    for h in hours:
        oo = dict(o, dep=base.replace(hour=h, minute=0).isoformat(timespec="minutes"))
        r = energize(build_route(path, oo), veh, oo)
        pl = plan_with_fallback(r, veh, oo)
        if pl:
            rows.append({"hour": h, "totalMin": pl["totalMin"], "conf": pl["conf"], "arr": pl["arrDest"]})
    if not rows:
        return {"rows": [], "best": None, "current": base.hour}
    best = min(rows, key=lambda x: x["totalMin"] + (1 - x["conf"]) * 240)
    return {"rows": rows, "best": best["hour"], "current": base.hour}


def what_if(route, o):
    veh = vehicle(o["veh"])
    cap = veh["kwh"] * o["health"] / 100
    base = route["kwh"]
    variants = []
    if not veh["two"] and o.get("ac"):
        variants.append(("Air conditioning off", {"ac": False}))
    if o["pax"] > 1:
        variants.append(("One fewer person", {"pax": o["pax"] - 1}))
    if (o.get("lug") or 0) > 0:
        variants.append(("No luggage", {"lug": 0}))
    if o["style"] != "eco":
        variants.append(("Eco driving (70 km/h cap)", {"style": "eco"}))
    if o["style"] != "fast":
        variants.append(("Fast driving (100 km/h cap)", {"style": "fast"}))
    if o["health"] < 100:
        variants.append(("Battery at full health", {"health": 100}))
    rows = []
    for name, ch in variants:
        oo = dict(o, **ch)
        r = energize(build_route(route["path"], oo), veh, oo)
        cap_o = veh["kwh"] * oo["health"] / 100
        rows.append({"label": name, "dKwh": r["kwh"] - base, "dBattery": round(base / cap * 100 - r["kwh"] / cap_o * 100)})
    return {"baseKwh": base, "rows": rows}


def straight_through(route, p, o):
    """Battery needed at the start to drive without stopping, or the stops still needed from 100%."""
    veh = vehicle(o["veh"])
    cap = veh["kwh"] * o["health"] / 100
    need = route["kwh"] / cap * 100 + o["minArr"]
    out = {"needSoc": round(need), "possible": need <= 100, "currentStops": len(p["stops"]), "stopsAtFull": None}
    if need > 100 and p["stops"] and o["soc"] < 100:
        full = plan_with_fallback(route, veh, dict(o, soc=100))
        out["stopsAtFull"] = len(full["stops"]) if full else None
    return out
