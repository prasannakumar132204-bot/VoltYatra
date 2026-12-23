# VoltYatra – Open Charge Map connection

The frontend now automatically requests Open Charge Map locations whenever a trip is planned
or the selected route/radius changes. Results appear as blue markers on the route map and in
the Live charging locations list.

## 1. Configure the API key
Open `backend/.env` (not `.env.example`) and set:

```env
OCM_API_KEY=YOUR_OPEN_CHARGE_MAP_API_KEY
```

Keep the key private. Do not paste it into frontend files or commit your `.env` file.

## 2. Restart VoltYatra
Stop the running server with `Ctrl+C`, then run `start-voltYatra.bat` again from the project root.
The backend loads `.env` at startup.

## 3. Verify the backend
Open `http://localhost:8000/api/live-chargers/status`.
It should show `"enabled": true`.

Then open `http://localhost:8000/docs`, run `GET /api/live-chargers` with a valid
latitude, longitude and radius. A successful response should include `source`, `chargers`,
`count` and `fetchedAt`.

## 4. Verify the frontend
Open `http://localhost:8000`, plan a trip, and wait for the Live charging locations section.
Blue markers are Open Charge Map directory entries. Click a marker to inspect its details.

Important: Open Charge Map provides charging-location directory data and reported status.
It does not guarantee live connector availability. A status such as `Unknown` is not a
confirmed working/available charger. VoltYatra's reliability scores remain separate from
the provider's directory status.

The frontend searches around the middle of the selected route, not the entire route corridor.
Use the radius selector (10/25/50/100 km) to broaden or narrow the search. If the provider
returns no results, check the API key, internet connection, and backend terminal logs.


## Charger selection and fallback features

The route map overlays the loaded Open Charge Map directory locations. Select a connector filter to update both the visible map pins and the results list. Click a map pin to open its details. The nearest-reachable suggestion is an estimate based on the trip's battery percentage, reserve target, selected vehicle capacity and a conservative energy-consumption assumption; it is not telemetry from the vehicle.

Use **Mark unavailable** on a selected directory location to simulate a failed charger and display the nearest other estimated-reachable result as a fallback. This is a local planning action only: it does not update the provider's status. Open Charge Map listings are directory data and do not guarantee real-time connector availability.
