# Feature workspaces interaction fix

The six feature cards in Command Centre previously navigated to existing top-level views or back to the same `#command` hash. They were descriptions, not dedicated workspaces. They are now buttons that open separate in-page workspaces with their own headings, back navigation and interactive controls.

- Connector compatibility: city/radius discovery, connector filter, search and matching station list.
- Multi-stop reach planning: battery, reserve and rated-range controls plus reachable directory stations.
- Trust/freshness: verification-age tiers and station evidence list.
- Cost/green intelligence: distance, consumption and tariff controls with energy/cost calculation.
- Edge AI monitoring: direct navigation to the existing Edge Telemetry page.
- Live mobility dashboard: refreshable Tamil Nadu city network, station counts, vehicle profile, battery and driving scenario controls.

No new backend endpoints or dependencies were added. Directory data remains provider-supplied; estimates are not live vehicle telemetry or guarantees of charger availability.
