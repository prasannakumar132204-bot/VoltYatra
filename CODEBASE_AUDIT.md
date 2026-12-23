# VoltYatra Senior Engineering Review

Review scope: the latest Cinematic Showroom / Operations Suite ZIP. The review focused on preserving the existing React + Vite, FastAPI, SQLite, charger data providers, vehicle catalogue, garage, trip planner, Command Centre, ledger and Edge Telemetry.

## Findings and actions

| Area | Finding | Action in this review |
|---|---|---|
| Vehicle catalogue | Frontend held a second performance catalogue that could drift from the backend vehicle records. | Command Centre takes canonical vehicle name, battery and connector data from `meta.vehicles`; only planning-performance assumptions remain in a small local map. Vehicle selection is synchronized with the trip form. |
| Garage state | Local vehicle selection could be reset by an effect that observed the local selection itself. | The synchronization effect depends on the shared trip vehicle only, avoiding a self-triggered selection loop. |
| Station freshness | OCM `DateLastStatusUpdate` was previously conflated with an on-site verification date. | OCM normalization now retains `lastStatusUpdate` and leaves `lastVerified` empty. Trust UI labels the date basis rather than calling a provider status timestamp a field inspection. OSM `check_date` / `survey:date` remains distinguishable as field-check information. |
| Fetch timestamps | A cached record could be presented as newly fetched on every API request. | The API preserves the original aggregator `fetchedAt` and exposes a separate `servedAt`. |
| External provider pressure | Four city searches could launch concurrently, each invoking multiple public directory sources. | Multi-city search uses a concurrency limit of two workers and keeps partial results / warnings when one source fails. |
| Cache growth | In-process live charger cache had no fixed upper bound. | Added expired-entry pruning and a 128-entry cap. |
| External media | Publisher image URLs can fail due to network, hotlinking or remote changes. | Added local fallback artwork and image error handling in Garage, VehicleHero and Command Centre. |
| Unknown vehicle IDs | An unknown future vehicle could silently display the Nexon fallback media. | Unknown IDs now use a generic labelled fallback and do not offer a misleading model video. |
| Overlay accessibility | Video overlays could trap scroll and lacked an Escape close path. | Added body-scroll locking and Escape-key dismissal / cleanup. |
| Windows setup | A partial `node_modules` folder could cause the launcher to skip npm dependency restore. | Both Windows launchers check for `node_modules\\.bin\\vite.cmd` and run `npm ci` if it is absent. |
| CI runtime | CI used an older Node runtime. | CI setup uses Node 24. |
| Agent consistency | Repeated feature additions risked duplicate apps, mismatched vehicle catalogues and inaccurate data claims. | Added `AGENTS.md` guardrails and skill setup guidance tailored to this project. |

## Intentional architecture decisions

- Keep one React application and one FastAPI service. No microservices or new database migration were introduced.
- Preserve existing API paths and response contract keys.
- Keep provider directory records separate from live operational availability.
- Keep range, emissions, speed, battery and AI-style scenarios labelled as estimates/simulations unless measured data is available.
- Do not invent missing connector types, station verification dates or source coverage.
- Keep the existing cinematic vehicle/showroom media and Command Centre modules intact.

## Verification

- Backend: `python -m pytest -q` — **19 passed**.
- Python compilation: `python -m compileall -q app tests scripts` — completed successfully.
- Frontend syntax: all **19 JS/JSX files** parsed with Babel; **0 syntax errors**.
- ZIP integrity: verified after packaging.
- Vite production build: **not verified here**. Dependency installation did not complete in this environment, and the available Rollup optional binary was for Windows rather than this Linux test runtime. On Windows, run `npm ci` then `npm run build` from `frontend` before launch.

## Files changed in this review

- `backend/app/live_chargers.py`
- `backend/app/main.py`
- `backend/tests/test_engine.py`
- `frontend/src/App.jsx`
- `frontend/src/components/CommandCentre.jsx`
- `frontend/src/components/Garage.jsx`
- `frontend/src/components/VehicleHero.jsx`
- `frontend/src/components/vehicleMedia.js`
- `frontend/src/components/mediaFallback.js` (new)
- `frontend/public/media-unavailable.svg` (new)
- `frontend/src/styles.css`
- `start-voltYatra.bat`
- `start-frontend.bat`
- `.github/workflows/ci.yml`
- `README.md`
- `AGENTS.md`
- `SKILLS_SETUP.md` (new)
