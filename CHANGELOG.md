# Changelog

## 1.1.0

### Added
- **Real road shapes and elevation.** `backend/scripts/fetch_roads.py` downloads every road in the network from OpenRouteService once and saves `app/roads_cache.json`. The map then follows the real roads, distances come from the road network, chargers sit on the real road line, and the battery model uses real elevation. Without the file, the app keeps the straight-line network.
- **Offline mode.** The website keeps the last plan, its insights and the app settings in the browser. If the server or the internet drops, it shows the saved plan with a clear note and a "Try again" button.
- **Share link.** "Copy link" creates a short link that opens the same trip, already planned, on any phone or laptop.
- **Copy trip sheet.** Plain-text trip sheet with times, stops, charge levels, backups and cost, ready to paste into WhatsApp or SMS.
- **Battery needed to skip charging.** The What-if card says the starting battery needed to drive straight through, or how many stops a full battery still needs.
- **Light and dark switch** in the header (Auto, Light, Dark), remembered per browser.
- **Per-network report limit** (`REPORTS_PER_IP_PER_HOUR`, default 30) on top of the per-device limit, to slow down spam.
- **GitHub Actions CI** runs the backend tests and builds the website on every push.
- 5 new tests (16 in total).

### Changed
- Plans and insights are cached for repeat requests. Any new or cleared report refreshes the cache, so scores are never stale. A repeated plan now returns in a few milliseconds.
- Network errors show a plain message instead of a browser error.
- `/api/health` and `/api/meta` report whether real roads are in use.

## 1.0.0
- First release: energy model, Charger Reliability Score, backup-aware planner, stranding test, best time to leave, what-if, charger ledger, crowd reports, optional Gemini Flash-Lite briefing, charger CSV import, Docker and Render deploy.


## Live charger decision-support upgrade

- Live Open Charge Map locations are overlaid on the route map; selected and locally marked-unavailable locations use distinct marker colours.
- Added connector filters for CCS/CCS2, Type 2, CHAdeMO and LECCS/15A. The map pins and list follow the selected filter.
- Map markers open a detail popup with provider listing details and the directory-data availability caveat.
- Added a nearest reachable charger suggestion using the selected vehicle, battery percentage, reserve target, route progress and a conservative consumption estimate.
- Added a local unavailable simulation and a reachable fallback recommendation. This does not modify Open Charge Map provider records or assert real-time hardware status.

## Cinematic showroom and operations UI
- Added a Netflix-style Discover/EV Garage landing page with horizontally scrolling model and video rails.
- Added model-specific exterior/interior photo references and publisher-hosted walkaround videos for the seven configured EV profiles.
- Trip Planner vehicle hero now follows the selected model and includes exterior/interior views, perspective control, walkaround video and a simulated speed/battery cockpit.
- Command Centre now presents four separate operating workspaces only: station trust/freshness, cost/green intelligence, Edge AI station monitoring and live mobility dashboard.
- Added a locally bundled 3D concept scene for charging-hub trust and live-mobility surfaces, plus an attributed real-world charging example and Tamil Nadu station walkthrough video.


## Physics & Validation usability refinement

- Reworked the energy calculator around a driver-friendly form and a clear kWh result.
- Moved elevation, temperature, road surface and vehicle-mass override into optional advanced settings.
- Hid detailed energy breakdown and technical equations behind opt-in disclosures.
- Moved charger reliability and published-trip validation into separate expandable panels.
- Added responsive layouts, loading states, input validation and clearer error messages.
