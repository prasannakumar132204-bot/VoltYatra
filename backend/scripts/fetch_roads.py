"""Download real road shapes and elevation for every road in the network (one time).

Usage (from the backend folder, with the virtual environment active):
    1. Get a free key at https://account.heigit.org (free Standard key for openrouteservice)
    2. Put it in backend/.env as  ORS_API_KEY=your-key
    3. python scripts/fetch_roads.py

This makes one OpenRouteService request per road (35 requests, well inside the free
2,000 per day) and writes app/roads_cache.json. Restart the API afterwards. The map then
follows the real roads, distances come from the road network, and the battery model uses
real elevation. Delete roads_cache.json to go back to the built-in straight-line network.

Already-downloaded roads are kept, so you can stop and run it again safely.
"""
import json
import math
import os
import sys
import time

import httpx
from dotenv import load_dotenv

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
load_dotenv(os.path.join(os.path.dirname(HERE), ".env"))

from app.data import EDGES, NODES, ROADS_PATH  # noqa: E402

URL = "https://api.openrouteservice.org/v2/directions/driving-car/geojson"
MAX_POINTS = 300  # per road; enough for a smooth line and a 1 km elevation profile


def parse_feature(js):
    """Return (km, [[lat, lon, elevation_m], ...]) from an ORS GeoJSON directions response."""
    feat = js["features"][0]
    coords = feat["geometry"]["coordinates"]
    km = feat["properties"]["summary"]["distance"] / 1000.0
    pts = [[round(c[1], 5), round(c[0], 5), round(c[2], 1) if len(c) > 2 else 0.0] for c in coords]
    if len(pts) > MAX_POINTS:
        k = math.ceil(len(pts) / MAX_POINTS)
        pts = pts[::k] + [pts[-1]]
    return km, pts


def fetch(client, key, a, b):
    A, B = NODES[a], NODES[b]
    body = {"coordinates": [[A["lon"], A["lat"]], [B["lon"], B["lat"]]], "elevation": True, "radiuses": [3000, 3000]}
    r = client.post(URL, json=body, headers={"Authorization": key, "Content-Type": "application/json"}, timeout=30)
    if r.status_code == 429:
        time.sleep(20)
        r = client.post(URL, json=body, headers={"Authorization": key, "Content-Type": "application/json"}, timeout=30)
    r.raise_for_status()
    return parse_feature(r.json())


def main():
    key = os.getenv("ORS_API_KEY")
    if not key:
        print("ORS_API_KEY is not set. Add it to backend/.env (see the top of this file).")
        sys.exit(1)
    cache = {}
    if os.path.exists(ROADS_PATH):
        with open(ROADS_PATH, encoding="utf-8") as f:
            cache = json.load(f)
    done = failed = 0
    with httpx.Client() as client:
        for e in EDGES:
            name = f'{e["a"]}-{e["b"]}'
            if name in cache:
                done += 1
                continue
            try:
                km, pts = fetch(client, key, e["a"], e["b"])
                cache[name] = {"km": km, "coords": pts}
                done += 1
                print(f"  {NODES[e['a']]['n']} to {NODES[e['b']]['n']}: {km:.1f} km, {len(pts)} points")
                with open(ROADS_PATH, "w", encoding="utf-8") as f:
                    json.dump(cache, f)
            except Exception as ex:  # keep going; the road falls back to a straight line
                failed += 1
                print(f"  {NODES[e['a']]['n']} to {NODES[e['b']]['n']}: failed ({ex})")
            time.sleep(1.6)  # stay under 40 requests per minute
    print(f"\nRoads ready: {done} of {len(EDGES)}. Failed: {failed}.")
    print(f"Saved {ROADS_PATH}. Restart the API to use them.")


if __name__ == "__main__":
    main()
