# VoltYatra development handoff

This is a partial completion of the original project, not a certified R1–R5 release. Original upload retained unchanged. No official R4/R5 specification or raw published telemetry CSV was found in the archive. No live API credentials were supplied.

## Changes
- Planner excludes chargers with an active recent failure from both primary and backup selection; accounts for departure detour energy and exposes backup arrival SOC. The fault exclusion applies while the latest qualifying report is down and remains in the 60-day history window.
- Existing frontend replan flow now selects the backend recommendation and displays previous versus updated stops and backups.
- Crowd reports accept descriptions and optional base64 JPEG/PNG evidence, stored in SQLite using additive schema updates. Size and signature checks only; full image decoding, metadata stripping, authentication and moderation remain outstanding.
- Charger API identifies simulated data. Admin reset token comparison uses constant-time comparison. R2 rejects unknown vehicle IDs and bounds temperature and stop rate.
- Existing source, UI and demo network preserved. Windows virtual environment and generated caches omitted from distribution. Original database retained.

## Requirement matrix
| Requirement | Status |
|---|---|
| R1 | Existing route planning plus failure exclusion, backup SOC and comparison; backend regression verified. Browser workflow not verified. |
| R2 | Existing physics and sensitivity endpoints; input validation improved. Actual published dataset absent; MAPE not verified. |
| R3 | Existing OCM/OSM directory and report scoring; description/photo storage added. Live service, Telangana coverage, real-station planning, admin verification and persistent merge not verified/implemented. |
| R4 | Existing IP/device limits and admin reset token; official scope missing. Full authentication, RBAC, audit and upload hardening not implemented. |
| R5 | Official specification missing; not implemented. |
| UI | Existing dark/light UI retained; comparison and evidence controls added. Frontend build/browser test blocked by dependency availability. |

## Tests
Baseline: 23 passed. Updated suite: 24 passed. New regression tests failure exclusion from stops and backups, backup arrival reserve, persistence of evidence metadata, duplicate rate limit, invalid photo and unauthorized reset. Fixture photo is synthetic and checks signature/storage only. Frontend npm offline install failed (missing cached yallist package); online attempt did not complete. No frontend build or browser test claimed.

## Run (Windows PowerShell, two terminals)
Backend:
```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8001
```
Frontend:
```powershell
cd frontend
npm ci
npm run dev
```
Open http://localhost:5173. API documentation: http://localhost:8001/docs. Run backend tests with `python -m pytest -q` from backend using the configured environment.

## Demo
Choose Vijayawada to Visakhapatnam demo, Nexon 45, 90% battery, 3 passengers, 20 kg luggage. Record initial stops and backups. Open a planned demo charger, enter description and optionally a JPEG/PNG, select Not working. The UI requests a fresh plan and shows comparison. Check the failed charger is absent from primary and backup recommendations. This is simulated charger data, not real-time availability. If no safe route exists, do not treat the fallback warning as a guarantee.

## Remaining work
Supply official R4/R5 documents, published JAC CSV, and OCM key. Complete authenticated driver/operator/admin workflows, review and merge history, secure upload processing, real charger routing, live integration tests, frontend dependency installation/build and browser acceptance tests. Validate actual measured energy independently; do not claim 10% MAPE until measured. Existing single-process cache and device/IP rate limits are prototype controls, not production security.

## Second revision — master UI and security
- Added persistent driver registration, PBKDF2 password hashing, hashed expiring bearer sessions, logout, administrator/operator provisioning, role checks for moderation and authenticated telemetry, audit records for account and moderation actions, and rejection of reports from reliability cache. `AUTH_REQUIRED=true` enables authenticated report and telemetry writes; default demo mode intentionally preserves anonymous reporting. Do not expose demo mode publicly. Admin reset still uses its separate legacy token. Authentication endpoint rate limiting, station ownership, full audit coverage, station merging, and photo review access remain unfinished.
- Photo uploads now decode JPEG/PNG with Pillow, limit pixel count, resize and re-encode without original metadata. Existing stored photos are not migrated.
- Added account workspace and admin report review UI, AP/Telangana city search choices, refined navigation, typography, responsive account layout and reduced-motion CSS. Existing garage, planner and other workspaces preserved. Visual review not performed.
- Run `python -m scripts.create_account admin1 admin` from backend to provision an admin, or replace role with `operator`. Password entered interactively. Set AUTH_REQUIRED=true in backend/.env for authenticated mode. Driver self-registration via Account page.
- Actual second revision backend test run: 25 passed in 6.12s using isolated SQLite database. Added test for registration, wrong password, driver/admin authorization, anonymous report rejection, moderation and logout. Frontend offline npm ci failed because yallist 3.1.1 is not cached; no build or browser verification. Live directory credentials and official R4/R5 documents and measured R2 dataset still absent. No claim of full completion.
