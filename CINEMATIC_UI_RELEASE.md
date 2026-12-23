# VoltYatra Cinematic UI Release

## Product layout
- `#garage` is the Discover/showroom landing page, with a cinematic hero and horizontally scrolling vehicle and video rails.
- `#plan` remains the dedicated trip-planning page. Its vehicle view follows the model selected in the Trip Form.
- `#command` is a separate Operations Command Centre with exactly four workspaces: Station Trust & Freshness, EV Cost & Green Intelligence, Edge AI Station Monitoring, and Live Mobility Dashboard.
- Existing ledger and edge pages remain available.

## Vehicle media and cockpit
- Model-specific exterior and interior photo references are mapped for Nexon EV 45, Nexon EV 35 (D35), Punch EV 35, Tiago EV 24, XUV400 39.4, MG ZS EV 50.3 and Ather 450 series.
- Each profile has a publisher-hosted walkaround video embedded from YouTube.
- Exterior view has a perspective control. Interior view shows model-specific cabin/dashboard imagery and a speed/battery simulator.
- The simulated cockpit is not connected to actual vehicle telemetry. Real speed, battery and maintenance fault data need an OBD-II/CAN interface and vehicle-specific integration.

## Station trust visuals
- `station-trust-3d.png` is a locally bundled, AI-generated 3D concept render of an EV hub. It is labelled as illustrative, not a photograph of a specific listed station.
- Trust workspace additionally shows an attributed real-world public charging photo example and an embedded Tamil Nadu charging-station walkthrough video. Neither is represented as proof of the operational status of an individual OCM/OSM station.

## Media and deployment
- Model images are hotlinked to the sources listed in `MEDIA_ASSET_NOTES.md`; the browser needs internet access to load those third-party images and video embeds.
- Confirm publisher/OEM usage terms and obtain rights before commercial deployment. For production, host licensed assets in `frontend/public` or a managed media CDN.
- No backend API contracts were changed by this UI release. The backend vehicle profile list includes the Nexon EV 35 (D35) profile.
