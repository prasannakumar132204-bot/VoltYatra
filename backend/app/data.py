"""Static data for the VoltYatra demo network.

Towns, roads and vehicle figures are approximate. Charger sites, the five
networks and their seeded report histories are SIMULATED for the demo; the
network names are fictional. Replace CHARGER_ROWS with real data using
scripts/import_chargers.py (Ministry of Power list / Open Charge Map).
"""
import json
import math
import os
import random
import time

NODES = {
    "CHN": {"n": "Chennai", "lat": 13.08, "lon": 80.27, "el": 6, "city": True},
    "CGL": {"n": "Chengalpattu", "lat": 12.69, "lon": 79.98, "el": 36},
    "TDV": {"n": "Tindivanam", "lat": 12.23, "lon": 79.65, "el": 70},
    "PDY": {"n": "Puducherry", "lat": 11.94, "lon": 79.81, "el": 3, "city": True},
    "VPM": {"n": "Villupuram", "lat": 11.94, "lon": 79.49, "el": 45},
    "ULP": {"n": "Ulundurpet", "lat": 11.69, "lon": 79.29, "el": 70},
    "PBL": {"n": "Perambalur", "lat": 11.23, "lon": 78.88, "el": 140},
    "TRY": {"n": "Tiruchirappalli", "lat": 10.80, "lon": 78.69, "el": 88, "city": True},
    "TNJ": {"n": "Thanjavur", "lat": 10.79, "lon": 79.14, "el": 59},
    "MPR": {"n": "Manapparai", "lat": 10.61, "lon": 78.42, "el": 165},
    "DGL": {"n": "Dindigul", "lat": 10.36, "lon": 77.98, "el": 280},
    "MLR": {"n": "Melur", "lat": 10.03, "lon": 78.34, "el": 120},
    "MDU": {"n": "Madurai", "lat": 9.93, "lon": 78.12, "el": 135, "city": True},
    "BTG": {"n": "Batlagundu", "lat": 10.16, "lon": 77.76, "el": 330},
    "KDI": {"n": "Kodaikanal", "lat": 10.24, "lon": 77.49, "el": 2133},
    "KRR": {"n": "Karur", "lat": 10.96, "lon": 78.08, "el": 122},
    "NMK": {"n": "Namakkal", "lat": 11.22, "lon": 78.17, "el": 220},
    "SLM": {"n": "Salem", "lat": 11.66, "lon": 78.15, "el": 278, "city": True},
    "ATR": {"n": "Attur", "lat": 11.60, "lon": 78.60, "el": 250},
    "ERD": {"n": "Erode", "lat": 11.34, "lon": 77.72, "el": 183},
    "CBE": {"n": "Coimbatore", "lat": 11.02, "lon": 76.96, "el": 411, "city": True},
    "KGI": {"n": "Krishnagiri", "lat": 12.52, "lon": 78.21, "el": 500},
    "HSR": {"n": "Hosur", "lat": 12.74, "lon": 77.83, "el": 880},
    "BLR": {"n": "Bengaluru", "lat": 12.97, "lon": 77.59, "el": 920, "city": True},
    "VLR": {"n": "Vellore", "lat": 12.92, "lon": 79.13, "el": 216},
    "VNR": {"n": "Virudhunagar", "lat": 9.58, "lon": 77.96, "el": 100},
    "TEN": {"n": "Tirunelveli", "lat": 8.71, "lon": 77.76, "el": 47},
    "KKM": {"n": "Kanyakumari", "lat": 8.08, "lon": 77.54, "el": 30},
    # Andhra Pradesh (NH16 corridor)
    "VJA": {"n": "Vijayawada", "lat": 16.51, "lon": 80.65, "el": 20, "city": True},
    "ELR": {"n": "Eluru", "lat": 16.71, "lon": 81.10, "el": 22},
    "RJY": {"n": "Rajahmundry", "lat": 17.00, "lon": 81.78, "el": 14, "city": True},
    "KKD": {"n": "Kakinada", "lat": 16.99, "lon": 82.25, "el": 5, "city": True},
    "TNI": {"n": "Tuni", "lat": 17.36, "lon": 82.55, "el": 20},
    "ANK": {"n": "Anakapalle", "lat": 17.69, "lon": 83.00, "el": 20},
    "VSP": {"n": "Visakhapatnam", "lat": 17.69, "lon": 83.22, "el": 10, "city": True},
}

_EDGE_ROWS = [
    ("CHN", "CGL", 56, "exp"), ("CGL", "TDV", 66, "exp"), ("TDV", "VPM", 38, "nh"), ("TDV", "PDY", 38, "sh"),
    ("PDY", "VPM", 40, "sh"), ("VPM", "ULP", 42, "nh"), ("ULP", "PBL", 70, "nh"), ("PBL", "TRY", 55, "nh"),
    ("TRY", "TNJ", 58, "nh"), ("PDY", "TNJ", 175, "sh"), ("TRY", "MPR", 40, "nh"), ("MPR", "DGL", 58, "nh"),
    ("DGL", "MDU", 65, "nh"), ("TRY", "MLR", 100, "nh"), ("MLR", "MDU", 30, "nh"), ("DGL", "BTG", 37, "sh"),
    ("MDU", "BTG", 72, "sh"), ("BTG", "KDI", 52, "ghat"), ("MDU", "VNR", 50, "nh"), ("VNR", "TEN", 105, "nh"),
    ("TEN", "KKM", 85, "nh"), ("TRY", "KRR", 80, "nh"), ("KRR", "ERD", 65, "nh"), ("ERD", "CBE", 100, "nh"),
    ("KRR", "DGL", 75, "sh"), ("KRR", "NMK", 45, "nh"), ("NMK", "SLM", 55, "nh"), ("SLM", "ERD", 65, "nh"),
    ("SLM", "KGI", 115, "nh"), ("KGI", "HSR", 50, "nh"), ("HSR", "BLR", 40, "city"), ("ULP", "ATR", 95, "nh"),
    ("ATR", "SLM", 52, "nh"), ("CHN", "VLR", 140, "exp"), ("VLR", "KGI", 92, "nh"),
    # Andhra Pradesh: Vijayawada to Visakhapatnam on NH16 (about 350 km) plus a coastal alternative via Kakinada
    ("VJA", "ELR", 62, "nh"), ("ELR", "RJY", 86, "nh"), ("RJY", "TNI", 80, "nh"), ("TNI", "ANK", 72, "nh"),
    ("ANK", "VSP", 42, "nh"), ("RJY", "KKD", 65, "sh"), ("KKD", "TNI", 68, "sh"),
]
EDGES = [{"a": a, "b": b, "km": km, "type": t, "i": i} for i, (a, b, km, t) in enumerate(_EDGE_ROWS)]

ADJ = {k: [] for k in NODES}
for _e in EDGES:
    ADJ[_e["a"]].append((_e["b"], _e))
    ADJ[_e["b"]].append((_e["a"], _e))


# ---------- real road shapes (optional) ----------
# scripts/fetch_roads.py stores OpenRouteService road geometry with elevation in app/roads_cache.json.
# When present, road lengths, the map lines, charger positions and elevation all come from it.
ROADS_PATH = os.getenv("VOLTYATRA_ROADS", os.path.join(os.path.dirname(__file__), "roads_cache.json"))
ROADS_LOADED = False


def _hav_km(lat1, lon1, lat2, lon2):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


def _attach_geometry(e, coords, km):
    cum = [0.0]
    for (la1, lo1, _), (la2, lo2, _) in zip(coords, coords[1:]):
        cum.append(cum[-1] + _hav_km(la1, lo1, la2, lo2))
    total = cum[-1] or 1.0
    e["geo"] = coords
    e["geo_f"] = [c / total for c in cum]
    e["km"] = round(km, 1)


if os.path.exists(ROADS_PATH):
    try:
        with open(ROADS_PATH, encoding="utf-8") as _f:
            _roads = json.load(_f)
        for _e in EDGES:
            _key = f'{_e["a"]}-{_e["b"]}'
            _r = _roads.get(_key)
            if _r and len(_r.get("coords", [])) >= 2:
                _attach_geometry(_e, _r["coords"], _r["km"])
        ROADS_LOADED = any("geo" in _e for _e in EDGES)
    except (OSError, ValueError, KeyError):
        ROADS_LOADED = False


def geo_point(e, fa):
    """(lat, lon, elevation) at fraction fa along edge e in its stored a -> b orientation."""
    import bisect
    fs = e["geo_f"]
    fa = min(1.0, max(0.0, fa))
    hi = min(len(fs) - 1, max(1, bisect.bisect_left(fs, fa)))
    lo = hi - 1
    span = (fs[hi] - fs[lo]) or 1.0
    t = (fa - fs[lo]) / span
    a, b = e["geo"][lo], e["geo"][hi]
    return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t


def edge_line(e, forward=True, max_points=None):
    """[[lat, lon], ...] for drawing; straight line when no geometry is cached."""
    if "geo" in e:
        pts = [[round(c[0], 5), round(c[1], 5)] for c in e["geo"]]
        if max_points and len(pts) > max_points:
            k = math.ceil(len(pts) / max_points)
            pts = pts[::k] + [pts[-1]]
    else:
        pts = [[NODES[e["a"]]["lat"], NODES[e["a"]]["lon"]], [NODES[e["b"]]["lat"], NODES[e["b"]]["lon"]]]
    return pts if forward else pts[::-1]


def edge_of(a, b):
    for to, e in ADJ[a]:
        if to == b:
            return e
    raise KeyError(f"No road between {a} and {b}")


ROAD = {
    "exp": {"v": 95, "crr": 0.010, "name": "expressway"},
    "nh": {"v": 85, "crr": 0.011, "name": "national highway"},
    "sh": {"v": 65, "crr": 0.013, "name": "state highway"},
    "city": {"v": 35, "crr": 0.012, "name": "city road"},
    "ghat": {"v": 28, "crr": 0.014, "name": "ghat road"},
}

# Approximate presets. Verify against official specification sheets before relying on them.
VEHICLES = [
    {"id": "nexon45", "n": "Tata Nexon EV 45", "kwh": 43, "mass": 1490, "cd": 0.33, "a": 2.40, "dc": 60, "ac": 7.2, "calib": 1.00, "two": False, "conn": ["CCS2", "Type2"]},
    {"id": "nexon35", "n": "Tata Nexon EV 35", "kwh": 30, "mass": 1450, "cd": 0.33, "a": 2.40, "dc": 50, "ac": 7.2, "calib": 1.00, "two": False, "conn": ["CCS2", "Type2"]},
    {"id": "punch35", "n": "Tata Punch EV 35", "kwh": 33, "mass": 1350, "cd": 0.36, "a": 2.30, "dc": 50, "ac": 7.2, "calib": 1.00, "two": False, "conn": ["CCS2", "Type2"]},
    {"id": "tiago24", "n": "Tata Tiago EV 24", "kwh": 22, "mass": 1235, "cd": 0.36, "a": 2.10, "dc": 25, "ac": 7.2, "calib": 1.02, "two": False, "conn": ["CCS2", "Type2"]},
    {"id": "xuv400", "n": "Mahindra XUV400 39.4", "kwh": 37.5, "mass": 1580, "cd": 0.36, "a": 2.55, "dc": 50, "ac": 7.2, "calib": 1.00, "two": False, "conn": ["CCS2", "Type2"]},
    {"id": "zsev", "n": "MG ZS EV 50.3", "kwh": 48, "mass": 1620, "cd": 0.33, "a": 2.50, "dc": 75, "ac": 7.4, "calib": 0.99, "two": False, "conn": ["CCS2", "Type2"]},
    {"id": "ather450", "n": "Ather 450X (scooter)", "kwh": 2.6, "mass": 111, "cd": 0.8, "a": 0.62, "dc": 3, "ac": 3, "calib": 1.00, "two": True, "conn": ["LECCS", "15A"]},
]
VEH_BY_ID = {v["id"]: v for v in VEHICLES}


def vehicle(vid):
    return VEH_BY_ID.get(vid, VEHICLES[0])


# Fictional demo networks. prior = starting belief of uptime, truth = used only to seed simulated reports.
NETS = {
    "HG": {"n": "Highway Grid", "kind": "Private highway network", "prior": 0.88, "truth": 0.95},
    "KC": {"n": "Kaveri Charge", "kind": "Private city network", "prior": 0.84, "truth": 0.88},
    "FS": {"n": "FuelStop EV", "kind": "Fuel-station chargers", "prior": 0.62, "truth": 0.60},
    "HM": {"n": "Host chargers", "kind": "Hotels and malls", "prior": 0.75, "truth": 0.78},
    "PS": {"n": "Public sector legacy", "kind": "Older government units", "prior": 0.55, "truth": 0.50},
    "OT": {"n": "Imported operator", "kind": "Imported from a public list", "prior": 0.70, "truth": 0.70},
}

SITES = {
    "plaza": {"n": "Highway plaza", "det": 0.3, "occ": 0.04, "rep": 14},
    "city": {"n": "City hub", "det": 1.5, "occ": 0.06, "rep": 12},
    "fuel": {"n": "Fuel station", "det": 0.5, "occ": 0.03, "rep": 6},
    "hotel": {"n": "Hotel", "det": 1.0, "occ": 0.02, "rep": 5},
    "mall": {"n": "Mall", "det": 3.0, "occ": 0.06, "rep": 8},
    "public": {"n": "Public parking", "det": 1.0, "occ": 0.03, "rep": 3},
}

# (at, fraction along road or None for a town, name, network, site, kW, connectors, price per kWh)
CHARGER_ROWS = [
    ("CHN", None, "Guindy city hub", "KC", "city", 60, "CCS2 Type2 LECCS", 22),
    ("CHN", None, "Anna Nagar mall basement", "HM", "mall", 30, "CCS2 Type2 15A", 20),
    ("CHN-CGL", .35, "Vandalur toll plaza", "FS", "fuel", 30, "CCS2", 19),
    ("CHN-CGL", .7, "Guduvancheri food court", "HG", "plaza", 60, "CCS2 Type2 15A", 21),
    ("CGL", None, "Chengalpattu bus stand", "PS", "public", 15, "Type2 15A", 12),
    ("CGL-TDV", .3, "Madurantakam highway plaza", "HG", "plaza", 120, "CCS2 Type2", 22),
    ("CGL-TDV", .65, "Acharapakkam fuel station", "FS", "fuel", 30, "CCS2 15A", 19),
    ("CGL-TDV", .9, "Olakkur motel", "HM", "hotel", 25, "CCS2 Type2", 18),
    ("TDV", None, "Tindivanam bypass hub", "KC", "city", 60, "CCS2 Type2 LECCS", 21),
    ("TDV-VPM", .5, "Mailam fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("VPM", None, "Villupuram junction", "PS", "public", 15, "Type2 15A", 12),
    ("VPM-ULP", .4, "Vikravandi toll plaza", "HG", "plaza", 60, "CCS2 Type2 15A", 21),
    ("VPM-ULP", .8, "Thirunavalur fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("ULP", None, "Ulundurpet food plaza", "HG", "plaza", 120, "CCS2 Type2 LECCS 15A", 22),
    ("ULP-PBL", .3, "Thozhudur fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("ULP-PBL", .62, "Veppur motel", "HM", "hotel", 25, "CCS2 Type2", 18),
    ("ULP-PBL", .86, "Perambalur north fuel station", "FS", "fuel", 50, "CCS2", 20),
    ("PBL", None, "Perambalur bypass hub", "KC", "city", 60, "CCS2 Type2 LECCS", 21),
    ("PBL-TRY", .45, "Padalur highway plaza", "HG", "plaza", 60, "CCS2 Type2 15A", 21),
    ("PBL-TRY", .8, "Samayapuram temple parking", "PS", "public", 15, "Type2 15A", 12),
    ("TRY", None, "Tiruchirappalli city hub", "KC", "city", 60, "CCS2 Type2 LECCS", 21),
    ("TRY", None, "Trichy junction mall", "HM", "mall", 30, "CCS2 Type2 15A", 20),
    ("TRY-MPR", .5, "Viralimalai fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("MPR", None, "Manapparai highway plaza", "HG", "plaza", 60, "CCS2 Type2 15A", 21),
    ("MPR-DGL", .4, "Vadamadurai fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("MPR-DGL", .75, "Ayyalur motel", "HM", "hotel", 25, "CCS2 Type2", 18),
    ("DGL", None, "Dindigul bypass hub", "KC", "city", 60, "CCS2 Type2 LECCS", 21),
    ("DGL-MDU", .4, "Kodai Road highway plaza", "HG", "plaza", 60, "CCS2 Type2 15A", 21),
    ("DGL-MDU", .8, "Samayanallur fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("MDU", None, "Madurai Mattuthavani hub", "KC", "city", 60, "CCS2 Type2 LECCS", 21),
    ("MDU", None, "Madurai mall", "HM", "mall", 30, "CCS2 Type2 15A", 20),
    ("TRY-MLR", .3, "Thuvarankurichi fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("TRY-MLR", .65, "Kottampatti highway plaza", "HG", "plaza", 60, "CCS2 Type2 15A", 21),
    ("MLR", None, "Melur fuel station", "FS", "fuel", 30, "CCS2 15A", 19),
    ("BTG", None, "Batlagundu hotel", "HM", "hotel", 25, "CCS2 Type2 15A", 18),
    ("MDU-BTG", .5, "Usilampatti fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("BTG-KDI", .55, "Perumalmalai viewpoint", "PS", "public", 15, "Type2 15A", 13),
    ("KDI", None, "Kodaikanal lake hub", "KC", "city", 30, "CCS2 Type2 15A", 23),
    ("VNR", None, "Virudhunagar fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("VNR-TEN", .45, "Kovilpatti highway plaza", "HG", "plaza", 60, "CCS2 Type2 15A", 21),
    ("TEN", None, "Tirunelveli city hub", "KC", "city", 60, "CCS2 Type2 LECCS", 21),
    ("TEN-KKM", .5, "Nanguneri fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("KKM", None, "Kanyakumari hotel", "HM", "hotel", 25, "CCS2 Type2 15A", 18),
    ("KRR", None, "Karur bypass hub", "KC", "city", 60, "CCS2 Type2 LECCS", 21),
    ("TRY-KRR", .5, "Kulithalai fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("KRR-ERD", .5, "Kodumudi motel", "HM", "hotel", 25, "CCS2 Type2", 18),
    ("ERD", None, "Erode city hub", "KC", "city", 60, "CCS2 Type2 LECCS", 21),
    ("ERD-CBE", .35, "Perundurai highway plaza", "HG", "plaza", 120, "CCS2 Type2 15A", 22),
    ("ERD-CBE", .7, "Avinashi fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("CBE", None, "Coimbatore Gandhipuram hub", "KC", "city", 60, "CCS2 Type2 LECCS", 21),
    ("SLM", None, "Salem city hub", "KC", "city", 60, "CCS2 Type2 LECCS", 21),
    ("NMK-SLM", .5, "Rasipuram fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("NMK", None, "Namakkal highway plaza", "HG", "plaza", 60, "CCS2 Type2 15A", 21),
    ("SLM-KGI", .35, "Dharmapuri highway plaza", "HG", "plaza", 60, "CCS2 Type2 15A", 21),
    ("SLM-KGI", .7, "Kaveripattinam fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("KGI", None, "Krishnagiri toll plaza", "HG", "plaza", 120, "CCS2 Type2 LECCS 15A", 22),
    ("HSR", None, "Hosur city hub", "KC", "city", 60, "CCS2 Type2 LECCS", 21),
    ("BLR", None, "Electronic City hub", "KC", "city", 60, "CCS2 Type2 LECCS", 21),
    ("BLR", None, "Silk Board mall", "HM", "mall", 30, "CCS2 Type2 15A", 20),
    ("ULP-ATR", .5, "Chinnasalem fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("ATR", None, "Attur highway plaza", "HG", "plaza", 60, "CCS2 Type2 15A", 21),
    ("CHN-VLR", .3, "Sriperumbudur highway plaza", "HG", "plaza", 60, "CCS2 Type2 15A", 21),
    ("CHN-VLR", .65, "Kaveripakkam fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("VLR", None, "Vellore city hub", "KC", "city", 60, "CCS2 Type2 LECCS", 21),
    ("VLR-KGI", .5, "Ambur highway plaza", "HG", "plaza", 60, "CCS2 Type2 15A", 21),
    ("TRY-TNJ", .5, "Vallam fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("TNJ", None, "Thanjavur city hub", "KC", "city", 30, "CCS2 Type2 15A", 20),
    ("PDY-TNJ", .3, "Cuddalore fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("PDY-TNJ", .65, "Chidambaram hotel", "HM", "hotel", 25, "CCS2 Type2 15A", 18),
    ("PDY", None, "Beach Road hub", "KC", "city", 30, "CCS2 Type2 15A", 20),
    # Andhra Pradesh demo chargers (simulated; replace with Open Charge Map data in R3)
    ("VJA", None, "Benz Circle hub", "KC", "city", 60, "CCS2 Type2 LECCS", 21),
    ("VJA", None, "Vijayawada city mall", "HM", "mall", 30, "CCS2 Type2 15A", 20),
    ("VJA-ELR", .3, "Gannavaram highway plaza", "HG", "plaza", 60, "CCS2 Type2 15A", 21),
    ("VJA-ELR", .7, "Hanuman Junction fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("ELR", None, "Eluru bypass hub", "KC", "city", 60, "CCS2 Type2 LECCS", 21),
    ("ELR-RJY", .3, "Tadepalligudem highway plaza", "HG", "plaza", 120, "CCS2 Type2 15A", 22),
    ("ELR-RJY", .55, "Tanuku fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("ELR-RJY", .85, "Nidadavolu motel", "HM", "hotel", 25, "CCS2 Type2", 18),
    ("RJY", None, "Rajahmundry Godavari hub", "KC", "city", 60, "CCS2 Type2 LECCS", 21),
    ("RJY", None, "Rajahmundry city mall", "HM", "mall", 30, "CCS2 Type2 15A", 20),
    ("RJY-TNI", .35, "Gokavaram highway plaza", "HG", "plaza", 60, "CCS2 Type2 15A", 21),
    ("RJY-TNI", .7, "Prathipadu fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("TNI", None, "Tuni toll plaza", "HG", "plaza", 120, "CCS2 Type2 LECCS 15A", 22),
    ("TNI-ANK", .4, "Payakaraopeta fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("TNI-ANK", .75, "Narsipatnam motel", "HM", "hotel", 25, "CCS2 Type2", 18),
    ("ANK", None, "Anakapalle highway plaza", "HG", "plaza", 60, "CCS2 Type2 15A", 21),
    ("ANK-VSP", .5, "Pendurthi fuel station", "FS", "fuel", 50, "CCS2", 20),
    ("VSP", None, "Visakhapatnam Beach Road hub", "KC", "city", 60, "CCS2 Type2 LECCS", 21),
    ("VSP", None, "Vizag Gajuwaka mall", "HM", "mall", 30, "CCS2 Type2 15A", 20),
    ("RJY-KKD", .5, "Samalkot fuel station", "FS", "fuel", 30, "CCS2", 19),
    ("KKD", None, "Kakinada port hub", "KC", "city", 60, "CCS2 Type2 LECCS", 21),
    ("KKD-TNI", .5, "Annavaram highway plaza", "HG", "plaza", 60, "CCS2 Type2 15A", 21),
]

# If scripts/import_chargers.py has produced app/chargers_custom.json, use it instead of the demo rows.
_CUSTOM = os.path.join(os.path.dirname(__file__), "chargers_custom.json")
if os.path.exists(_CUSTOM):
    with open(_CUSTOM, encoding="utf-8") as _f:
        CHARGER_ROWS = [tuple(r) for r in json.load(_f)]

TRUTH_OVERRIDE = {
    "Ulundurpet food plaza": 0.98,
    "Thozhudur fuel station": 0.35,
    "Perambalur north fuel station": 0.82,
    "Vikravandi toll plaza": 0.95,
    "Kodai Road highway plaza": 0.94,
}

DAY = 86400.0
SERVER_START = time.time()


def _build_chargers():
    rnd = random.Random(20261031)
    out = []
    for i, (at, frac, name, net, site, kw, conn, price) in enumerate(CHARGER_ROWS):
        edge = node = None
        if frac is None:
            node = at
            lat = NODES[at]["lat"] + (rnd.random() - .5) * .03
            lon = NODES[at]["lon"] + (rnd.random() - .5) * .03
            frac_a = None
        else:
            a, b = at.split("-")
            edge = edge_of(a, b)
            frac_a = frac if edge["a"] == a else 1 - frac
            if "geo" in edge:
                lat, lon, _ = geo_point(edge, frac_a)
            else:
                A, B = NODES[edge["a"]], NODES[edge["b"]]
                lat = A["lat"] + (B["lat"] - A["lat"]) * frac_a
                lon = A["lon"] + (B["lon"] - A["lon"]) * frac_a
        truth = TRUTH_OVERRIDE.get(name, min(.99, max(.2, NETS[net]["truth"] + (rnd.random() - .5) * .16)))
        reps = []
        for _ in range(round(SITES[site]["rep"] * (.6 + rnd.random() * .8))):
            age = rnd.random() * 60
            u = rnd.random()
            if u < .08:
                s = "occ"
            elif u < .08 + .92 * truth:
                s = "slow" if rnd.random() < .07 else "ok"
            else:
                s = "down"
            reps.append({"t": SERVER_START - age * DAY, "s": s, "user": False})
        if name == "Perambalur north fuel station":
            reps += [{"t": SERVER_START - d * DAY, "s": "down", "user": False} for d in (.25, 1.6, 2.9)]
        if name == "Ulundurpet food plaza":
            reps += [{"t": SERVER_START - d * DAY, "s": "ok", "user": False} for d in (.15, .6)]
        reps.sort(key=lambda r: r["t"])
        place = NODES[node]["n"] if node else f'{NODES[edge["a"]]["n"]} to {NODES[edge["b"]]["n"]}'
        out.append({
            "id": f"c{i}", "name": name, "net": net, "site": site, "kw": kw, "conn": conn.split(),
            "price": price, "edge": edge, "frac": frac_a, "node": node, "lat": round(lat, 5), "lon": round(lon, 5),
            "det": SITES[site]["det"], "place": place, "seed_reports": reps,
        })
    return out


CHARGERS = _build_chargers()
CH_BY_ID = {c["id"]: c for c in CHARGERS}

DEMOS = [
    {"label": "Vijayawada to Visakhapatnam", "veh": "nexon45", "from": "VJA", "to": "VSP", "soc": 90, "minArr": 15, "pax": 3, "lug": 20, "ac": True, "style": "normal", "health": 95, "hour": 7},
    {"label": "Chennai to Madurai", "veh": "nexon45", "from": "CHN", "to": "MDU", "soc": 90, "minArr": 15, "pax": 3, "lug": 20, "ac": True, "style": "normal", "health": 95, "hour": 7},
    {"label": "Madurai to Kodaikanal", "veh": "nexon45", "from": "MDU", "to": "KDI", "soc": 55, "minArr": 20, "pax": 4, "lug": 40, "ac": True, "style": "normal", "health": 95, "hour": 9},
    {"label": "Bengaluru to Coimbatore", "veh": "zsev", "from": "BLR", "to": "CBE", "soc": 85, "minArr": 15, "pax": 2, "lug": 20, "ac": True, "style": "normal", "health": 92, "hour": 6},
]
