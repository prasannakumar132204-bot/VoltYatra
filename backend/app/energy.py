"""Per-segment EV energy model.

F = m g Crr cos(theta) + m g sin(theta) + 0.5 rho Cd A v^2
E = F d / eta_drive                  (F > 0)
E = -min(eta_regen |F| d, P_regen t) (F < 0)
E_total = E + (P_ac + P_aux) t + stops * 0.5 m v^2 * 0.55
"""
import bisect
import math

from .data import ROAD

ETA_DRIVE = 0.88
ETA_REGEN = 0.62


def seg_energy(s, veh, o):
    m = veh["mass"] + 75 * max(1, o["pax"]) + float(o.get("lug") or 0)
    g, v, d = 9.81, s["v"] / 3.6, s["len"] * 1000
    sin = (s["z1"] - s["z0"]) / d
    cos = math.sqrt(1 - min(0.99, sin * sin))
    rho = 1.225 * 288 / (273 + s["T"])
    F = m * g * ROAD[s["type"]]["crr"] * cos + m * g * sin + 0.5 * rho * veh["cd"] * veh["a"] * v * v
    t = d / v
    if F >= 0:
        Ej = F * d / ETA_DRIVE
    else:
        cap = (2000 if veh["two"] else 40000) * t
        Ej = -min(-F * d * ETA_REGEN, cap)
    Ej *= veh["calib"]
    p_aux = 20 if veh["two"] else 250
    p_ac = 0.0
    if o.get("ac") and not veh["two"]:
        p_ac = min(2500, max(300, 300 + 90 * (s["T"] - 20))) if s["T"] > 20 else 250
    e_stop = s["stops"] * s["len"] * 0.5 * m * v * v * 0.55
    ac = p_ac * t / 3.6e6
    trac = (Ej + e_stop) / 3.6e6
    aux = p_aux * t / 3.6e6
    return {"kwh": trac + ac + aux, "ac": ac, "trac": trac, "aux": aux, "h": t / 3600}


def energize(route, veh, o):
    E, Tm, P = [0.0], [0.0], [0.0]
    ac = trac = aux = climb = 0.0
    for s in route["segs"]:
        e = seg_energy(s, veh, o)
        E.append(E[-1] + e["kwh"])
        Tm.append(Tm[-1] + e["h"])
        P.append(s["km0"] + s["len"])
        ac += e["ac"]; trac += e["trac"]; aux += e["aux"]
        if s["z1"] > s["z0"]:
            climb += s["z1"] - s["z0"]
    route.update({"E": E, "Tm": Tm, "P": P, "kwh": E[-1], "hours": Tm[-1],
                  "parts": {"ac": ac, "trac": trac, "aux": aux}, "climb": climb})
    return route


def _interp(route, arr, x):
    P = route["P"]
    if x <= 0:
        return arr[0]
    if x >= route["total"]:
        return arr[-1]
    hi = bisect.bisect_right(P, x)
    lo = hi - 1
    span = (P[hi] - P[lo]) or 1
    return arr[lo] + (arr[hi] - arr[lo]) * (x - P[lo]) / span


def e_at(route, x):
    return _interp(route, route["E"], x)


def t_at(route, x):
    return _interp(route, route["Tm"], x)
