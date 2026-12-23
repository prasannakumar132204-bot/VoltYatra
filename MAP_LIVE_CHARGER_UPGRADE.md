# Live charger map markers

This upgrade displays Open Charge Map directory results directly on the VoltYatra Leaflet route map.

## What changed
- Live directory locations use prominent blue map markers.
- The map viewport expands to include valid live charger coordinates, so loaded chargers are not silently left outside the route-only map bounds.
- Hovering a blue marker shows the charger name; clicking it opens a popup with address, operator, reported status, distance and connector/power details when supplied.
- The map legend distinguishes live directory pins from VoltYatra's reliability markers and planned charging stops.

## Important data note
Open Charge Map results are directory listings. A listing or its status field does not guarantee that a charger is currently operational or available.

## Run on Windows
1. Extract this ZIP into a new folder, for example `C:\\VoltYatra_Map_Upgrade`.
2. Open that extracted folder and double-click `start-voltYatra.bat`.
3. Wait for Uvicorn to report that it is running, then open `http://localhost:8001`.
4. Create a trip. Live directory results load around the selected route midpoint; use the radius selector or Refresh button to update them.
5. Blue markers on the map are Open Charge Map directory locations. Click one to inspect its details.

Keep the CMD window open while using the app. Do not extract over your working project; use a separate folder so you can return to the previous version if needed.
