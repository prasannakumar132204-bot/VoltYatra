from fastapi.testclient import TestClient
from app.main import app
from app.security import connection,create_account
from app import db

def test_roles_and_sessions(monkeypatch,tmp_path):
    monkeypatch.setattr(db,'DB_PATH',str(tmp_path/'auth.db'))
    monkeypatch.setenv('AUTH_REQUIRED','true')
    with TestClient(app) as c:
        data={'username':'driver1','password':'strong-password-123'}
        assert c.post('/api/auth/register',json=data).status_code==201
        assert c.post('/api/auth/login',json={**data,'password':'wrong-password-123'}).status_code==401
        token=c.post('/api/auth/login',json=data).json()['token']; h={'Authorization':'Bearer '+token}
        assert c.get('/api/auth/me',headers=h).json()['role']=='driver'
        assert c.get('/api/auth/reports',headers=h).status_code==403
        report={'chargerId':'c5','status':'down','deviceId':'test-device'}
        assert c.post('/api/reports',json=report).status_code==401
        assert c.post('/api/reports',json=report,headers=h).status_code==200
        with connection() as con: create_account(con,'admin1','strong-password-456','admin')
        a=c.post('/api/auth/login',json={'username':'admin1','password':'strong-password-456'}).json()['token']; ah={'Authorization':'Bearer '+a}
        rows=c.get('/api/auth/reports',headers=ah).json(); assert len(rows)==1
        assert c.post(f'/api/auth/reports/{rows[0]["id"]}/review',json={'decision':'rejected'},headers=ah).status_code==200
        assert not db.user_reports('c5')
        assert c.post('/api/auth/logout',headers=h).status_code==200
        assert c.get('/api/auth/me',headers=h).status_code==401
    db.load_cache()
