# VoltYatra multi-source charger directory

## Goal
VoltYatra now targets **100 unique, publicly listed charging locations** in the selected search radius. The target is a coverage goal, not a generated dataset or a promise that 100 records will always be returned.

## Sources integrated
- **Open Charge Map**: uses `OCM_API_KEY` from `backend/.env`; requests up to 100 records for the selected centre/radius.
- **OpenStreetMap via Overpass API**: reads `amenity=charging_station` elements and mapped socket tags. It is a community-maintained map source; connector details can be incomplete.

Both providers are queried independently. If one provider is unavailable, results from the other are still returned with a warning. Results are deduplicated using nearby coordinates plus station-name similarity; connector records from both sources are merged. Each result carries its source(s), source ID, coordinates, connector details where available, and directory-status caveat.

## API
`GET /api/live-chargers?lat=13.0827&lon=80.2707&distance=100`

Response includes `chargers`, `count`, `sources`, `warnings`, `targetCount` (100), `targetReached`, `search`, `fetchedAt`, `attribution`, and `dataMeaning`.

## Configuration
- `OCM_API_KEY`: Open Charge Map key. Keep it private in `backend/.env`.
- `OSM_OVERPASS_ENABLED=true`: enables the OpenStreetMap source (default true). Set false to disable it.

No extra Python package is required; the existing `httpx` dependency is used. Results are cached in process for 10 minutes to avoid excessive public API requests. Overpass endpoints may rate-limit or be temporarily unavailable.

## Data quality and limitations
- These are directory listings, not real-time charger heartbeat/availability data.
- OSM connector tags are mapped only when explicitly present. Missing tags remain unknown.
- India 15A / LECCS is not inferred from a generic domestic socket; only explicit labels are accepted.
- Stations without connector metadata remain visible under All connectors.
- Never fill the 100-location target with synthetic records. Show the actual deduplicated count and source warnings.
- OSM attribution: https://www.openstreetmap.org/copyright
- Open Charge Map: https://openchargemap.org/

## Search area in the UI
The live directory panel now offers two centres:
- **Chennai centre**: fixed search centre at 13.0827, 80.2707; choose 100 km to measure the Chennai coverage target.
- **Along route**: uses the midpoint of the currently selected route for trip-specific charger discovery.
