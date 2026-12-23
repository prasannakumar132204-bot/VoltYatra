import argparse, getpass
from app.security import connection, create_account
p=argparse.ArgumentParser(); p.add_argument('username'); p.add_argument('role',choices=['admin','operator']); a=p.parse_args()
pw=getpass.getpass('Password (12+ characters): ')
if len(pw)<12: raise SystemExit('Password too short')
with connection() as con: create_account(con,a.username,pw,a.role)
