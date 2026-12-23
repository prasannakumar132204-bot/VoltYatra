# VoltYatra

A website that plans electric-vehicle trips in India around chargers that actually work.

- Predicts battery use for every kilometre from the car, passengers and luggage, AC use, heat, traffic and hills.
- Gives every charger a **reliability score (0 to 100)** that learns from user reports.
- Picks charging stops by expected time *including the risk of a dead charger*, and never uses a stop without a reachable **backup charger**.
- One-tap reports ("Worked / Slow / Not working / Occupied") update the score at once and re-plan the trip.
- Extras: stranding test (1,500 simulated trips), best time to leave, what-if savings, charger ledger for operators, optional **Gemini Flash-Lite** trip briefing, and **Open Charge Map live directory search** with blue map markers.
- New in 1.1: real road shapes and elevation (OpenRouteService), offline mode for weak highway signal, share links, a WhatsApp-ready trip sheet, "battery needed to skip charging", faster repeat plans, a light/dark switch, and a per-network limit on reports. See `CHANGELOG.md`.

Tech: **Python 3.11 + FastAPI + SQLite** (backend) and **React + Vite + Leaflet** (frontend).

> **About the data.** Towns and road types are approximate; distances and elevation become real once you run `scripts/fetch_roads.py`. The charger sites, the five network names and their seeded report histories are **simulated** for the demo (a Tamil Nadu network). Vehicle figures are approximate presets; check them against official specs. You can load a real charger list with `scripts/import_chargers.py` (see below).

---

## Energy Insights experience

The Energy Insights page now uses a simple driver-first layout. Common trip inputs are shown first, optional conditions are tucked into **Advanced trip conditions**, and the calculated result is presented in plain language. The energy breakdown and technical equations are hidden behind opt-in disclosures, so everyday users do not need to understand the underlying physics. Charger reliability and published-trip validation are available in separate expandable sections.

See `PHYSICS_VALIDATION_GUIDE.md` for the user flow and Windows run commands.

---

## 1. Install these first (one time)

| Tool | Version | Download |
| --- | --- | --- |
| Python | 3.11 or newer | https://www.python.org/downloads/ (tick **"Add python.exe to PATH"** during install) |
| Node.js | 20 LTS or newer | https://nodejs.org/ |
| VS Code | any | https://code.visualstudio.com/ |

Check them: open **Command Prompt** and run

```
python --version
node --version
npm --version
```

Each should print a version number.

---

## Design skills for VS Code / GitHub Copilot (optional)

The frontend can be maintained without any skills installed. If you use the Skills CLI with GitHub Copilot, use Node.js 24 LTS (the CLI requires Node.js 22.20 or later). From the project root:

```cmd
npx skills@latest add emilkowalski/skills --agent github-copilot
```

For the Taste Skill, the previous version of this repository triggered a critical security warning in the installer on this machine. Re-run its security review before installing; do not bypass or force-install if a critical warning remains:

```cmd
npx skills@latest add https://github.com/Leonxlnx/taste-skill --skill design-taste-frontend --agent github-copilot
```

Skills are instructions for a compatible coding agent. They do not automatically change the application. Ask Copilot to inspect the current project, preserve API contracts, make one scoped change, and run the test/build commands.

## 2. Open the project

1. Unzip `voltyatra.zip` somewhere simple, for example `C:\Projects\voltyatra`.
2. Open VS Code, then **File > Open Folder...** and pick the `voltyatra` folder.
3. Open a terminal in VS Code: **Terminal > New Terminal**. If it says `PowerShell`, switch to Command Prompt with the small arrow next to the **+** and choose **Command Prompt** (this avoids a PowerShell permission error with virtual environments).

Folder layout:

```
voltyatra/
  backend/            FastAPI server (the engines live in backend/app)
    app/
      data.py           towns, roads, vehicles, demo chargers
      routing.py        route search (Yen's k shortest paths) and 1 km segments
      energy.py         physics energy model
      reliability.py    Charger Reliability Score
      planner.py        charging-stop planner with backup rule
      insights.py       briefing, stranding test, best departure, what-if
      gemini.py         optional Gemini Flash-Lite briefing
      weather.py        climate model or Open-Meteo forecast
      db.py             SQLite storage for reports
      main.py           API endpoints
    scripts/import_chargers.py   load a real charger list (CSV)
    scripts/fetch_roads.py       download real road shapes and elevation (one time)
    tests/test_engine.py
  frontend/           React website
    src/App.jsx, src/components/*.jsx, src/styles.css
  start-backend.bat   double-click to run the API
  start-frontend.bat  double-click to run the website
  Dockerfile, render.yaml   for deployment
```

---

## 3. Run it (the easy way)

1. Double-click **`start-voltYatra.bat`**. It opens separate backend and frontend terminals. On first run, Python and Node dependencies are installed (internet is required).
2. Keep both terminal windows open.
3. Open **http://localhost:5173** in Chrome or Edge. API docs are at **http://127.0.0.1:8001/docs**.

The page opens with a Chennai to Madurai trip already planned.

## 3b. Run it (step by step, in the VS Code terminal)

Terminal 1, the API:

```
cd backend
py -3.11 -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
python -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

Terminal 2 (click **+** for a new terminal), the website:

```
cd frontend
npm install
npm run dev
```

Then open http://localhost:5173.

API documentation (try every endpoint in the browser): http://127.0.0.1:8001/docs

---

## 4. Turn on nearby live charger listings (optional)

1. Register an application and copy its API key from your Open Charge Map profile's **My Applications** page.
2. Open `backend/.env` and set:
   ```
   OCM_API_KEY=your_open_charge_map_key
   ```
3. Restart the backend. In the route map, choose a search radius and click **Find live chargers**.

VoltYatra searches around the midpoint of the selected route and shows Open Charge Map directory listings as blue markers and a short list. These are directory records; a listed operational status does **not** guarantee a connector is available right now. If the key is missing or the provider is unavailable, the rest of trip planning continues to work.

## 4. Turn on Gemini Flash-Lite (optional)

1. Get a free API key at https://aistudio.google.com/apikey
2. Open `backend/.env` and set:
   ```
   GEMINI_API_KEY=your-key-here
   GEMINI_MODEL=gemini-2.5-flash-lite
   ```
3. Restart the backend window.

The "Trip briefing" card will now say **Gemini Flash-Lite**. If the key is missing, the call fails, or it takes longer than 5 seconds, the app shows the built-in summary instead, so the demo never breaks.

What is sent to Gemini: only the computed plan (towns, stops, scores, energy figures). No device ID and no text written by users. The reply must be JSON: `{ "summary", "warnings", "tips" }`. If Google renames the model, change `GEMINI_MODEL` to the current Flash-Lite model name listed in AI Studio.

## 4b. Real road shapes and elevation (optional, recommended before the demo)

Without this step the map draws straight lines between towns and elevation is estimated. With it, the map follows the real roads, distances come from the road network, and the battery chart uses real elevation.

1. Get a free key at https://account.heigit.org (sign up, then create a free **Standard** API key for openrouteservice).
2. Open `backend/.env` and set `ORS_API_KEY=your-key`. Save.
3. In the backend terminal (with `(.venv)` showing), stop the server with **Ctrl+C**, then run:
   ```
   python scripts\fetch_roads.py
   ```
   It downloads the 35 roads one by one (about 1 minute) and saves `backend/app/roads_cache.json`.
4. Start the server again: `uvicorn app.main:app --reload --port 8001`.

You only do this once; the file is reused every time, even offline. If a road fails to download it stays a straight line, and you can run the script again to fill the gaps. Delete `roads_cache.json` to go back to the straight-line network. When you deploy, commit `roads_cache.json` so the online version uses it too.

## 5. Live temperature (optional)

In `backend/.env` set `USE_LIVE_WEATHER=true` to use the free Open-Meteo hourly forecast for the towns on your route. Without internet it falls back to the built-in climate model.

---

## 6. Run the tests

```
cd backend
.venv\Scripts\activate
python -m pytest -q
```

You should see `23 passed` in the supplied fixed project (including the R2 endpoint and CSV-header regression tests). The tests check realistic energy use, that load, AC and speed raise energy, that climbs cost more than descents, that charging slows above 80%, that a fresh fault lowers a score, that every stop has a backup, that reporting a charger as dead removes it from the next plan, that real road files are read correctly, that cached plans refresh after a report, the per-network report limit, and the "skip charging" figure.

The same tests run automatically on GitHub for every push (`.github/workflows/ci.yml`), together with a build of the website. A green tick on the repository page means both passed.

---

## 7. Use a real charger list (optional)

1. Download a station list as CSV, for example the Ministry of Power state/district/location list (it has `location_name, latitude, longitude, charge_point_operators, charger_rating, chargers_type`), or any CSV with `name, latitude, longitude`.
2. Run:
   ```
   cd backend
   .venv\Scripts\activate
   python scripts\import_chargers.py C:\path\to\stations.csv
   ```
3. Restart the backend. Stations within 2 km of a town or 3 km of a road in the network are used; others are skipped.
4. To go back to the demo chargers, delete `backend/app/chargers_custom.json`.

Imported chargers start with no reports, so their score comes from the network prior until people report on them.

---

## 8. Demo script for judges (3 minutes)

1. **Reliability.** Click **Chennai to Madurai**. Point at the trip sheet: each stop has a score and a backup, and the second stop's note "Chosen over Perambalur north fuel station" (score in the 20s) shows the planner skipping a nearer charger that was reported broken today. Point at **Trip confidence**.
2. **Live report.** Click the first stop's name, then **Not working**. The toast shows the score dropping and "Your trip was re-planned"; the stop changes on the map and in the trip sheet.
3. **Terrain and load.** Click **Madurai to Kodaikanal**. The battery chart drops steeply on the ghat climb, and the grey elevation profile rises to about 2,100 m. In **What if**, show the saving from turning AC off or carrying fewer people.
4. **Proof.** Show the **Stranding test** (share of 1,500 simulated trips that arrive) and **Best time to leave**.
5. **Operators.** Open **Charger ledger**: average score per network and the worst sites first.
6. **Real-world touches.** Click **Copy trip sheet** and paste it into WhatsApp. Then switch off Wi-Fi and change a value: the site keeps showing the last plan with a "No connection" note, which is what a driver on a highway with weak signal needs.

Pitch line: *"India has added chargers fast, but many are down at any time. Other apps show where chargers are. VoltYatra tells you which ones will work, and never sends you to a stop without a backup."*

To clear all reports before a demo, set `ADMIN_TOKEN=something` in `.env`, restart, then open http://127.0.0.1:8001/docs, choose `DELETE /api/reports`, and enter that token in `x-admin-token`. Reports from one device are limited to one per charger every 30 minutes.

---

## 9. Put it online (free)

**Option A: one service on Render (recommended).** The Dockerfile builds the website and serves it from the API, so there is one URL.

1. Push this folder to a new GitHub repository.
2. On https://render.com choose **New > Blueprint**, pick the repository. Render reads `render.yaml`.
3. Add your `GEMINI_API_KEY` when asked (optional) and deploy. Open the URL Render gives you.

The free plan sleeps when idle; open the site a minute before your demo. On the free plan the SQLite file resets when the service restarts.

**Option B: website on Vercel, API on Render.**
- Deploy `backend` on Render as a Python web service: build `pip install -r requirements.txt`, start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, and set `CORS_ORIGINS` to your Vercel address.
- Deploy `frontend` on Vercel and set the environment variable `VITE_API_URL` to the Render address.

---

## 10. API summary

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/api/health` | Server status, version, report count, which optional features are on (Gemini, live weather, real roads) |
| GET | `/api/meta` | Vehicles, towns, roads, networks, demo trips |
| POST | `/api/plan` | Plan a trip: up to 3 routes with road shape, stops, backups, confidence, battery series (repeat requests are cached until a report changes the scores) |
| POST | `/api/insights` | Briefing (Gemini or built-in), stranding test, best departure, what-if, battery needed to skip charging |
| GET | `/api/chargers?hour=` | All chargers with scores at that hour |
| GET | `/api/chargers/{id}?hour=` | One charger with its 30-day report history |
| GET | `/api/ledger?hour=` | Network averages and all chargers |
| POST | `/api/reports` | Add a report `{chargerId, status: ok/slow/down/occ, deviceId}`; limited per device and per network |
| DELETE | `/api/reports` | Clear reports (needs `X-Admin-Token`) |

---

## 11. How the engines work

**Energy (per 1 km piece)**

```
F = m g Crr cos(theta) + m g sin(theta) + 0.5 rho Cd A v^2
E = F d / 0.88                         climbing or cruising
E = -min(0.62 |F| d, P_regen t)        regenerative braking downhill
E_total = E + (P_ac + P_aux) t + stops x 0.5 m v^2 x 0.55
```

Mass includes 75 kg per person and luggage. Temperature comes from the month, the hour and altitude (or the forecast). AC draws 0.3 to 2.5 kW depending on heat. Near big cities at peak hours, speed drops to 45% with stop-and-go.

**Charger Reliability Score**

```
P_work = (a0 + sum w x worked) / (a0 + b0 + sum w),   w = 0.5^(age_days / 7) x trust
Score  = 100 x P_work x P_free(arrival hour)
```

Starts from 10 pseudo-reports at the network's typical uptime. A "not working" report under a day old cuts the score further until someone confirms it works.

**Planner**

Dijkstra over (charger, battery %) states. Cost = drive + detour + charging + 6 min + (1 - p) x time to reach and use the backup. A stop must have another charger reachable with 3% to spare. The battery never drops below a 10% reserve.

```
Trip confidence = product over stops of [1 - (1 - p_stop)(1 - p_backup)]
```

---

## 12. Troubleshooting

| Problem | Fix |
| --- | --- |
| `'python' is not recognized` | Reinstall Python and tick "Add python.exe to PATH", or use `py` instead of `python`. |
| `.venv\Scripts\activate` gives a PowerShell security error | Use a Command Prompt terminal, or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once in PowerShell. |
| Website says "Cannot reach the VoltYatra server" | The backend is not running. Start `start-backend.bat` and refresh. |
| `Port 8001 is already in use` | Check `netstat -ano | findstr :8001`. If a VoltYatra API is already running, keep it and do not start a second copy. Otherwise identify the owning PID before stopping it. |
| Map is grey | The map tiles come from OpenStreetMap and need internet. Everything else works offline. |
| `fetch_roads.py` says `ORS_API_KEY is not set` | Add the key to `backend/.env`, save, and run the script again from the `backend` folder. |
| `fetch_roads.py` shows `failed (... 403 ...)` | The key is wrong or not active yet. Copy it again from the OpenRouteService dashboard. |
| Map still shows straight lines after fetching roads | Restart the backend; the road file is read when the server starts. |
| "No connection. Showing your last saved plan" | The site cannot reach the server. Check the backend window or your internet, then click **Try again**. |
| Briefing says "Built-in summary" after adding a key | Restart the backend after editing `.env`; check the key in AI Studio; check the model name. |

---

## 13. Ideas for next steps

- Live traffic speed from the TomTom Traffic API.
- Live charger status from Unified Bharat e-Charge or operator OCPI feeds when available.
- Hindi and Tamil interface, fleet mode for cabs and delivery 2-wheelers, slot booking.


## Engineering review and agent skills

- [Senior engineering audit and verification results](CODEBASE_AUDIT.md)
- [VS Code / GitHub Copilot skill setup and security guidance](SKILLS_SETUP.md)
- Project-specific coding guardrails are in `AGENTS.md`.


## Energy Insights
Open the **Energy Insights** item in the main navigation, or visit `http://localhost:5173/#method`. This workspace contains the segment energy model, AC/passenger sensitivity, published-trip validation, and Bayesian charger reliability calculation.

## System Architecture

![VoltYatra System Architecture](docs/architecture.webp)

