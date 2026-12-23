# VoltYatra – Energy Insights user guide

## What changed

The energy estimator is now designed for everyday drivers:
- The default view asks for vehicle, distance, speed, passenger count, luggage and air-conditioning preference.
- Less common route details (elevation, temperature, road type and vehicle-mass override) are under **Advanced trip conditions**.
- Results are shown in kWh and kWh/100 km, with a plain-language comparison for AC off and one extra passenger.
- The detailed energy breakdown is hidden until the user opens **How was this estimate calculated?**
- Equations and technical assumptions are further hidden under **Show technical calculation criteria**.
- Charger reliability and published-trip validation are separate, collapsed sections so they do not overwhelm the normal calculator flow.

## Run on Windows

Open two PowerShell terminals in VS Code.

### Backend

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
python -m uvicorn app.main:app --reload --port 8001
```

### Frontend

```powershell
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173`, then select **Energy Insights** in the top navigation.

## User flow

1. Select the EV and enter trip distance and average speed.
2. Set passengers, luggage and AC.
3. Optionally expand Advanced trip conditions to enter elevation, temperature, road surface or a vehicle mass override.
4. Select **Calculate energy estimate**.
5. Read the estimated kWh and kWh/100 km.
6. Expand **How was this estimate calculated?** only if interested in the plain-language breakdown.
7. Expand **Show technical calculation criteria** only when technical details are wanted.
8. Charger reliability and model validation can be opened below the calculator when needed.

## Validation and limitations

The published-trip validation panel accepts the raw JAC IEV40 telemetry CSV. It computes the measured and predicted energy for available complete trips and reports the per-trip errors. A PASS should only be claimed when the independent holdout rows all satisfy the configured 10% threshold. Do not use placeholder or simulated values as measured trip evidence.

The physics result is an estimate, not a guaranteed range. Wind, tyre pressure, traffic, driving style, battery temperature, vehicle health and vehicle-specific calibration can change actual energy consumption.
