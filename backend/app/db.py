"""SQLite storage for crowd reports. One small table; created on first run."""
import os
import sqlite3
import threading
import time

DB_PATH = os.getenv("VOLTYATRA_DB", os.path.join(os.path.dirname(os.path.dirname(__file__)), "voltyatra.db"))
VALID_STATUS = {"ok", "slow", "down", "occ"}
_lock = threading.Lock()
_cache = {}  # charger_id -> list of {"t", "s", "user"}
_version = [0]  # bumped on every write so cached plans are refreshed


def version():
    return _version[0]


def _conn():
    con = sqlite3.connect(DB_PATH, check_same_thread=False)
    con.execute(
        """CREATE TABLE IF NOT EXISTS reports (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            charger_id TEXT NOT NULL,
            status TEXT NOT NULL,
            device_id TEXT NOT NULL,
            created_at REAL NOT NULL
        )"""
    )
    columns = {row[1] for row in con.execute("PRAGMA table_info(reports)")}
    for name, kind in (("description", "TEXT"), ("photo", "BLOB"), ("photo_type", "TEXT")):
        if name not in columns:
            con.execute(f"ALTER TABLE reports ADD COLUMN {name} {kind}")
    con.execute("CREATE TABLE IF NOT EXISTS moderation(report_id INTEGER PRIMARY KEY, reviewer TEXT, decision TEXT, created REAL)")
    con.execute("CREATE INDEX IF NOT EXISTS idx_reports_charger ON reports(charger_id, created_at)")
    con.execute('''CREATE TABLE IF NOT EXISTS edge_telemetry (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        station_id TEXT NOT NULL,
        station_name TEXT NOT NULL,
        node_id TEXT NOT NULL,
        led_state TEXT NOT NULL,
        fault_code TEXT,
        queue_count INTEGER NOT NULL DEFAULT 0,
        solar_share_pct REAL,
        note TEXT,
        created_at REAL NOT NULL
    )''')
    con.execute("CREATE INDEX IF NOT EXISTS idx_edge_station_time ON edge_telemetry(station_id, created_at)")
    return con


def load_cache():
    """Read reports from the last 60 days into memory."""
    cutoff = time.time() - 60 * 86400
    with _lock:
        _cache.clear()
        con = _conn()
        for cid, status, ts in con.execute(
            "SELECT charger_id, status, created_at FROM reports WHERE created_at >= ? AND id NOT IN (SELECT report_id FROM moderation WHERE decision='rejected') ORDER BY created_at", (cutoff,)
        ):
            _cache.setdefault(cid, []).append({"t": ts, "s": status, "user": True})
        con.close()


def user_reports(charger_id):
    return _cache.get(charger_id, [])


def recent_from_device(charger_id, device_id, within_s=1800):
    con = _conn()
    row = con.execute(
        "SELECT COUNT(*) FROM reports WHERE charger_id=? AND device_id=? AND created_at>=?",
        (charger_id, device_id, time.time() - within_s),
    ).fetchone()
    con.close()
    return row[0] > 0


def add_report(charger_id, status, device_id, description=None, photo=None, photo_type=None):
    ts = time.time()
    with _lock:
        con = _conn()
        con.execute(
            "INSERT INTO reports (charger_id, status, device_id, created_at, description, photo, photo_type) VALUES (?,?,?,?,?,?,?)",
            (charger_id, status, device_id, ts, description, photo, photo_type),
        )
        con.commit()
        con.close()
        _cache.setdefault(charger_id, []).append({"t": ts, "s": status, "user": True})
        _version[0] += 1
    return ts


def count_reports():
    con = _conn()
    n = con.execute("SELECT COUNT(*) FROM reports").fetchone()[0]
    con.close()
    return n


def clear_reports():
    with _lock:
        con = _conn()
        con.execute("DELETE FROM moderation")
        con.execute("DELETE FROM reports")
        con.commit()
        con.close()
        _cache.clear()
        _version[0] += 1


def add_edge_telemetry(data):
    """Store a station-mounted phone's confirmed observation (prototype telemetry)."""
    ts = time.time()
    with _lock:
        con = _conn()
        cur = con.execute(
            "INSERT INTO edge_telemetry (station_id, station_name, node_id, led_state, fault_code, queue_count, solar_share_pct, note, created_at) VALUES (?,?,?,?,?,?,?,?,?)",
            (data["station_id"], data["station_name"], data["node_id"], data["led_state"], data.get("fault_code"), data.get("queue_count", 0), data.get("solar_share_pct"), data.get("note"), ts),
        )
        con.commit()
        row_id = cur.lastrowid
        con.close()
    return {"id": row_id, **data, "created_at": ts}


def list_edge_telemetry(limit=100):
    con = _conn()
    rows = con.execute(
        "SELECT id, station_id, station_name, node_id, led_state, fault_code, queue_count, solar_share_pct, note, created_at FROM edge_telemetry ORDER BY created_at DESC LIMIT ?",
        (limit,),
    ).fetchall()
    con.close()
    keys = ["id", "station_id", "station_name", "node_id", "led_state", "fault_code", "queue_count", "solar_share_pct", "note", "created_at"]
    return [dict(zip(keys, row)) for row in rows]
