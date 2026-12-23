# Tamil Nadu multi-city charging directory upgrade

## Search modes
- **Along route**: samples up to seven evenly spaced points along the selected route, queries the directory providers around each point, merges results by provider ID, and then keeps only stations within the 20 km route corridor.
- **Chennai / Coimbatore / Tiruchirappalli / Madurai**: searches the selected city centre using the chosen radius.
- **All four cities · Tamil Nadu**: searches the four city centres (up to 50 km per centre), merges records and connector metadata, and deduplicates repeated provider IDs.

## Data integrity
- Search results are actual directory records from Open Charge Map and OpenStreetMap/Overpass.
- One station can expose multiple connectors; all distinct connector records are merged when duplicate station records are combined.
- No synthetic stations are inserted to reach the 100-station target.
- City coverage and route coverage are separate modes; city-wide results must not be described as being along a particular trip route.
- Public directory listings do not guarantee that a charger is operational or available now.
- Overpass is community infrastructure and may rate-limit or return errors. Warnings are surfaced while successful source results remain visible.

## Validation
Run from `backend`:

```cmd
python -m pytest -q
```

Run from `frontend` on Windows after dependencies are available:

```cmd
npm ci
npm run build
```
