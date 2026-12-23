import base64
from fastapi.testclient import TestClient
from app.main import app
from app import db


def test_failure_excludes_primary_and_backup_and_persists_photo():
    db.clear_reports()
    trip = dict(veh='nexon45', **{'from':'VJA'}, to='VSP', soc=90, pax=3, lug=20)
    with TestClient(app) as c:
        first = c.post('/api/plan', json=trip).json()
        stop = first['routes'][first['selected']]['plan']['stops'][0]
        victim = stop['charger']['id']
        # Minimal PNG signature fixture; tests storage/type guard, not image decoding.
        from PIL import Image
        from io import BytesIO
        buf = BytesIO(); Image.new("RGB", (8,8)).save(buf, format="PNG")
        photo = base64.b64encode(buf.getvalue()).decode()
        payload = dict(chargerId=victim,status='down',deviceId='completion-test',description='Offline',photo=photo)
        report = c.post('/api/reports',json=payload)
        assert report.status_code == 200
        assert report.json()['after'] < report.json()['before']
        assert c.post('/api/reports',json=payload).status_code == 429
        db.load_cache()
        second = c.post('/api/plan',json=trip).json()
        for route in second['routes']:
            if route['plan']:
                for st in route['plan']['stops']:
                    assert st['charger']['id'] != victim
                    if st['backup']:
                        assert st['backup']['charger']['id'] != victim
                        assert st['backup']['arrivalSoc'] >= 3
        assert second['routes'][second['selected']]['plan']
        with db._conn() as con:
            assert con.execute('SELECT description,photo_type FROM reports WHERE charger_id=?',(victim,)).fetchone() == ('Offline','image/jpeg')
        assert c.delete('/api/reports').status_code == 403
        assert c.post('/api/reports',json=dict(payload,deviceId='invalid-photo',photo='bad!')).status_code == 422
    db.clear_reports()
