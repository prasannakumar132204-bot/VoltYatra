"""Persistent accounts and expiring opaque bearer sessions; demo mode is explicit."""
import os, time, hashlib, secrets, hmac
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from . import db
router = APIRouter(prefix='/api/auth')

def connection():
    con = db._conn()
    con.executescript('''CREATE TABLE IF NOT EXISTS accounts(username TEXT PRIMARY KEY, salt TEXT NOT NULL, password TEXT NOT NULL, role TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, username TEXT NOT NULL, expires REAL NOT NULL);
    CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, actor TEXT, action TEXT, created REAL);
    CREATE TABLE IF NOT EXISTS moderation(report_id INTEGER PRIMARY KEY, reviewer TEXT, decision TEXT, created REAL);''')
    return con

def digest(password, salt):
    return hashlib.pbkdf2_hmac('sha256', password.encode(), bytes.fromhex(salt), 600000).hex()

def token_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()

class Credentials(BaseModel):
    username: str = Field(min_length=3,max_length=64,pattern=r'^[a-zA-Z0-9_.-]+$')
    password: str = Field(min_length=12,max_length=128)

def audit(con, actor, action):
    con.execute('INSERT INTO audit(actor,action,created) VALUES(?,?,?)',(actor,action,time.time()))

def create_account(con, username, password, role):
    salt=secrets.token_hex(16)
    con.execute('INSERT INTO accounts VALUES(?,?,?,?)',(username.lower(),salt,digest(password,salt),role))

def identity(request, roles=(), demo=False):
    header=request.headers.get('authorization','')
    if not header and demo and os.getenv('AUTH_REQUIRED','false').lower() != 'true':
        return {'username':'demo','role':'driver'}
    if not header.startswith('Bearer '): raise HTTPException(401,'Sign in required')
    with connection() as con:
        row=con.execute('SELECT a.username,a.role FROM sessions s JOIN accounts a ON a.username=s.username WHERE token=? AND expires>?',(token_hash(header[7:]),time.time())).fetchone()
    if not row: raise HTTPException(401,'Session expired or invalid')
    if roles and row[1] not in roles: raise HTTPException(403,'Permission denied')
    return dict(username=row[0],role=row[1])

@router.post('/register',status_code=201)
def register(data: Credentials):
    with connection() as con:
        if con.execute('SELECT 1 FROM accounts WHERE username=?',(data.username.lower(),)).fetchone(): raise HTTPException(409,'Account exists')
        create_account(con,data.username,data.password,'driver')
        audit(con,data.username.lower(),'register')
    return {'ok':True}

@router.post('/login')
def login(data: Credentials):
    with connection() as con:
        row=con.execute('SELECT salt,password,role FROM accounts WHERE username=?',(data.username.lower(),)).fetchone()
        actual=digest(data.password,row[0] if row else '00'*16)
        if not row or not hmac.compare_digest(actual,row[1]): raise HTTPException(401,'Invalid credentials')
        token=secrets.token_urlsafe(32)
        con.execute('DELETE FROM sessions WHERE expires<=?',(time.time(),))
        con.execute('INSERT INTO sessions VALUES(?,?,?)',(token_hash(token),data.username.lower(),time.time()+28800))
        audit(con,data.username.lower(),'login')
    return {'token':token,'username':data.username.lower(),'role':row[2]}

@router.get('/me')
def me(request: Request): return identity(request)

@router.post('/logout')
def logout(request: Request):
    user=identity(request)
    with connection() as con:
        con.execute('DELETE FROM sessions WHERE token=?',(token_hash(request.headers['authorization'][7:]),))
        audit(con,user['username'],'logout')
    return {'ok':True}

@router.get('/reports')
def reports(request: Request):
    identity(request,('admin',))
    with connection() as con:
        con.row_factory=__import__('sqlite3').Row
        return [dict(r) for r in con.execute('SELECT r.id,charger_id,status,description,created_at,photo IS NOT NULL AS has_photo,m.decision FROM reports r LEFT JOIN moderation m ON m.report_id=r.id ORDER BY r.id DESC LIMIT 200')]

class Review(BaseModel):
    decision: __import__('typing').Literal['verified','rejected']

@router.post('/reports/{report_id}/review')
def review(report_id:int, data:Review, request:Request):
    user=identity(request,('admin',))
    with connection() as con:
        if not con.execute('SELECT 1 FROM reports WHERE id=?',(report_id,)).fetchone(): raise HTTPException(404,'Report not found')
        con.execute('INSERT OR REPLACE INTO moderation VALUES(?,?,?,?)',(report_id,user['username'],data.decision,time.time()))
        audit(con,user['username'],f'review:{report_id}:{data.decision}')
    db.load_cache(); db._version[0]+=1
    return {'ok':True}
