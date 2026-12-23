"""Small in-memory response cache.

Keys include the report version, so any new or cleared report makes old results unused.
Entries also expire after a few minutes because report weights decay with time.
"""
import json
import threading
import time
from collections import OrderedDict

from . import db

_lock = threading.Lock()
_store = OrderedDict()
MAX_ITEMS = 256
TTL_S = 300


def key(*parts):
    return json.dumps([db.version(), *parts], sort_keys=True, default=str)


def get(k):
    with _lock:
        hit = _store.get(k)
        if not hit:
            return None
        ts, val = hit
        if time.time() - ts > TTL_S:
            _store.pop(k, None)
            return None
        _store.move_to_end(k)
        return val


def put(k, val):
    with _lock:
        _store[k] = (time.time(), val)
        _store.move_to_end(k)
        while len(_store) > MAX_ITEMS:
            _store.popitem(last=False)
    return val


def clear():
    with _lock:
        _store.clear()
