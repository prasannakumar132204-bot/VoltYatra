"""Charger Reliability Score (CRS).

P_work = (a0 + sum w*worked) / (a0 + b0 + sum w)
w      = 0.5 ** (age_days / 7) * trust        (trust 2.5 for reports made in the app)
Score  = 100 * P_work * P_free(arrival hour)
"""
import time

from . import db
from .data import NETS, SITES, DAY

HALF_LIFE_DAYS = 7.0
PRIOR_STRENGTH = 10.0
USER_TRUST = 2.5
BAND_NAME = {"good": "Reliable", "warn": "Uncertain", "bad": "Unreliable"}


def all_reports(ch):
    return ch["seed_reports"] + db.user_reports(ch["id"])


def crs(ch, hour, now=None):
    now = now or time.time()
    prior = NETS[ch["net"]]["prior"]
    a, b = prior * PRIOR_STRENGTH, (1 - prior) * PRIOR_STRENGTH
    w_sum = occ_w = slow_w = 0.0
    last_ok = None
    latest = None
    for r in all_reports(ch):
        age = max(0.0, (now - r["t"]) / DAY)
        if age > 60:
            continue
        w = 0.5 ** (age / HALF_LIFE_DAYS) * (USER_TRUST if r.get("user") else 1.0)
        if r["s"] == "occ":
            occ_w += w
            continue
        ok = r["s"] in ("ok", "slow")
        if ok:
            a += w
            if last_ok is None or r["t"] > last_ok:
                last_ok = r["t"]
        else:
            b += w
        if r["s"] == "slow":
            slow_w += w
        w_sum += w
        if r["s"] != "slow" and (latest is None or r["t"] > latest["t"]):
            latest = r
    p_work = a / (a + b)
    recent_fault = bool(latest and latest["s"] == "down")
    if recent_fault:
        p_work *= 0.55
    h = int(hour) % 24
    peak = 0.06 if 17 <= h < 21 else (0.03 if 8 <= h < 11 else 0.0)
    occ = min(0.6, max(0.0, SITES[ch["site"]]["occ"] + peak + 0.3 * occ_w / (w_sum + occ_w + 3)))
    p_free = 1 - occ
    score = round(100 * p_work * p_free)
    conf = "High" if w_sum >= 5 else ("Medium" if w_sum >= 1.5 else "Low")
    band = "good" if score >= 80 else ("warn" if score >= 50 else "bad")
    return {
        "score": score, "pWork": round(p_work, 4), "pFree": round(p_free, 4), "p": p_work * p_free,
        "conf": conf, "band": band, "bandName": BAND_NAME[band],
        "lastOk": last_ok, "recentFault": recent_fault, "weight": round(w_sum, 2),
        "slowFrac": (slow_w / w_sum) if w_sum else 0.0,
    }


def history(ch, days=30, now=None):
    """Last report status per day, oldest first: 'ok' | 'down' | 'occ' | ''."""
    now = now or time.time()
    reps = all_reports(ch)
    out = []
    for i in range(days):
        d0 = now - (days - i) * DAY
        d1 = d0 + DAY
        rs = [r for r in reps if d0 <= r["t"] < d1]
        if not rs:
            out.append("")
        else:
            s = rs[-1]["s"]
            out.append("down" if s == "down" else "occ" if s == "occ" else "ok")
    return out
