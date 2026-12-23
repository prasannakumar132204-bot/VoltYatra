# VoltYatra Edge Telemetry prototype

This upgrade adds a separate **Edge telemetry** section and preserves the existing trip planner, map, live charger directory, connector filters, charger reports and ledger.

## What is implemented

- SQLite-backed station observations through `POST /api/edge/telemetry` and `GET /api/edge/telemetry`.
- Station/node identifiers, manually confirmed LED state (green/amber/red/unknown), visible fault-code text, queue count and operator-reported solar share.
- Old-phone rear-camera preview using browser `getUserMedia` on localhost/HTTPS.
- Station health summary and latest observation list.
- Safe-reach integration: a red fault observation removes a live charger from the route-page candidate list **when `station_id` exactly matches that charger's Open Charge Map numeric ID**. The existing battery-reach estimate then recommends another reachable station.
- Green-aware charger suggestion uses operator-reported solar share when available. It is a prototype preference signal, not a verified grid-carbon forecast.
- E-waste circularity counter counts distinct phone node IDs that have submitted observations; it does not claim a measured mass of e-waste avoided.

## How to test

1. Start VoltYatra as usual and open `http://localhost:8000/#edge`.
2. Enter the Open Charge Map numeric ID as **Station ID** if you want a fault report to affect that charger in the trip planner.
3. Enter a node ID such as `RETRO-PHONE-01`, choose a LED state, optionally add a fault code, queue count and solar share, then submit.
4. A red observation will mark the matching live charger as excluded from trip recommendations after telemetry refresh. Try a green observation to clear the latest station fault state.
5. Open `http://localhost:8000/docs` to inspect the new API endpoints.

## Important prototype boundaries

- Camera preview is included, but automatic computer-vision LED classification and OCR are **not** implemented. A human currently confirms the visible LED and types the displayed error code. Do not describe this build as automatic camera AI.
- A camera cannot measure voltage, current, temperature or earth leakage. Those require certified charger telemetry, suitable sensors, or an operator integration. Never use the LED observation as electrical safety certification.
- Queue count and solar share are operator-entered. There is no independent queue camera model, smart-meter feed, renewable-energy API or time-of-use grid carbon feed yet.
- Green-aware selection only uses a reported solar-share value for chargers whose station ID is linked to the OCM numeric ID. Unknown values stay unknown.
- Safe-reach is a conservative route-distance estimate using the trip's selected vehicle and battery inputs; it is not live GPS or turn-by-turn emergency dispatch.

## Next engineering stage

1. Add OCR / LED vision model on the edge device and require confidence thresholds plus human confirmation for fault alerts.
2. Add authenticated node registration, signed telemetry, timestamps, heartbeat and stale-node handling.
3. Integrate charger operator OCPP/OCPI or approved hardware data for electrical fault codes and actual availability.
4. Integrate a verified grid-carbon-intensity and solar-generation feed before advertising dynamic carbon-optimal rerouting.
5. Load-test the telemetry endpoint and move shared state to PostgreSQL/Redis before multi-instance deployment.
