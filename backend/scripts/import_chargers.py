"""Import a real charger list (CSV) into the VoltYatra network.

Usage (from the backend folder):
    python scripts/import_chargers.py path/to/stations.csv

The CSV needs these columns (header names are matched case-insensitively):
    name, latitude, longitude
Optional columns:
    operator, power_kw, connectors (e.g. "CCS2 Type2"), price (Rs per kWh), site (plaza/city/fuel/hotel/mall/public)

Works with the Ministry of Power station list (columns location_name, latitude, longitude,
charge_point_operators, charger_rating, chargers_type) after it is downloaded as CSV.

Each station is snapped to the nearest town (within 2 km) or road (within 3 km) of the demo
network. Stations further away are skipped. Output: app/chargers_custom.json, which the API
uses instead of the demo chargers. Delete that file to go back to the demo data.
Imported chargers start with no reports, so their score comes from the network prior until
users report on them.
"""
import csv
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from app.data import EDGES, NODES  # noqa: E402

ALIASES = {
    "name": ["name", "location_name", "station_name", "title"],
    "lat": ["latitude", "lat"],
    "lon": ["longitude", "lon", "lng"],
    "operator": ["operator", "charge_point_operators", "network"],
    "kw": ["power_kw", "charger_rating", "kw", "power"],
    "conn": ["connectors", "chargers_type", "connector_type"],
    "price": ["price", "tariff"],
    "site": ["site"],
}


def pick(row, key):
    lower = {k.lower().strip(): v for k, v in row.items()}
    for a in ALIASES[key]:
        if a in lower and str(lower[a]).strip():
            return str(lower[a]).strip()
    return None


def km_xy(lat, lon):
    return lon * 111.32 * math.cos(math.radians(11)), lat * 110.57


def snap(lat, lon):
    px, py = km_xy(lat, lon)
    best = None
    for k, n in NODES.items():
        nx, ny = km_xy(n["lat"], n["lon"])
        d = math.hypot(px - nx, py - ny)
        if d <= 2 and (best is None or d < best[0]):
            best = (d, k, None)
    if best:
        return best[1], None
    for e in EDGES:
        ax, ay = km_xy(NODES[e["a"]]["lat"], NODES[e["a"]]["lon"])
        bx, by = km_xy(NODES[e["b"]]["lat"], NODES[e["b"]]["lon"])
        dx, dy = bx - ax, by - ay
        t = max(0.02, min(0.98, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
        d = math.hypot(px - (ax + t * dx), py - (ay + t * dy))
        if d <= 3 and (best is None or d < best[0]):
            best = (d, f'{e["a"]}-{e["b"]}', round(t, 3))
    return (best[1], best[2]) if best else (None, None)


def normalise_conn(text, kw):
    t = (text or "").upper()
    out = []
    if "CCS" in t:
        out.append("CCS2")
    if "TYPE" in t or "AC" in t or "TYPE-II" in t:
        out.append("Type2")
    if "LEV" in t or "LECCS" in t:
        out.append("LECCS")
    if "15A" in t or "BHARAT AC" in t or "3 PIN" in t:
        out.append("15A")
    if not out:
        out = ["CCS2"] if kw >= 25 else ["Type2"]
    return " ".join(dict.fromkeys(out))


def main(path):
    rows, skipped = [], 0
    with open(path, encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            try:
                lat, lon = float(pick(row, "lat")), float(pick(row, "lon"))
            except (TypeError, ValueError):
                skipped += 1
                continue
            at, frac = snap(lat, lon)
            if not at:
                skipped += 1
                continue
            try:
                kw = float(pick(row, "kw") or 30)
            except ValueError:
                kw = 30.0
            site = pick(row, "site") or ("city" if frac is None else "fuel")
            if site not in ("plaza", "city", "fuel", "hotel", "mall", "public"):
                site = "city"
            name = pick(row, "name") or "Unnamed charger"
            op = pick(row, "operator")
            if op:
                name = f"{name} ({op})"
            price = float(pick(row, "price") or (20 if kw >= 25 else 13))
            rows.append([at, frac, name[:80], "OT", site, kw, normalise_conn(pick(row, "conn"), kw), price])
    out = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app", "chargers_custom.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(rows, f, indent=1)
    print(f"Imported {len(rows)} chargers, skipped {skipped} (too far from the demo network or missing coordinates).")
    print(f"Wrote {out}. Restart the API to use them.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(1)
    main(sys.argv[1])
