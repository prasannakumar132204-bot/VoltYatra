# VoltYatra live charger integration update

## What's changed
- Added a frontend API client for `GET /api/live-chargers`.
- Added a **Find live chargers** control under the route map with 10/25/50/100 km radius choices.
- Searches around the midpoint of the currently selected route.
- Displays Open Charge Map results as blue Leaflet markers with safe text-only popups.
- Displays a compact list with location, operator, reported status, distance and connector/power details.
- Added loading/error states and a note that directory status does not guarantee real-time connector availability.
- Updated `/api/health`, `/api/meta`, and `/api/live-chargers/status` to report whether an OCM key is configured.
- Added `OCM_API_KEY` to `backend/.env.example` and documented setup in `README.md`.

## Before running
1. Extract this ZIP into a **new folder**. Keep your old working folder as a backup.
2. Open `backend/.env` (create it by copying `backend/.env.example` if needed).
3. Set `OCM_API_KEY=your_new_key`.
4. Run `start-voltYatra.bat`. The first run installs dependencies and builds the frontend.

The archive intentionally does not include `.env`, `.venv`, `node_modules`, or the previous frontend build output. This avoids sharing secrets and ensures the updated React code is built on your machine.

**Security:** Your API key was visible in one of the screenshots you shared. For safety, generate a fresh key in your Open Charge Map account and use that new key in `backend/.env`.

## Validation
- Backend Python syntax checks passed.
- Existing backend test suite: **16 passed**.
- Frontend production build could not be run in this environment because npm dependencies were not available in the local cache. `start-voltYatra.bat` runs `npm install` and `npm run build` on your Windows machine.
