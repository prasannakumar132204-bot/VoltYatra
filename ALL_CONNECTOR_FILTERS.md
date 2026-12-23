# VoltYatra – All Connector Filters

The Live Charging Locations filter now covers the published Open Charge Map connector reference types, grouped into DC fast charging, AC vehicle connectors, domestic/industrial sockets, and specialist types. Each option displays the count of loaded locations with at least one matching connection.

Matching and safety rules:
- Filters use Open Charge Map `ConnectionTypeID` / `typeId` and explicit connector labels, never charger-type or current-type IDs.
- CCS Type 1 and CCS Type 2 are separate from AC Type 1 and AC Type 2.
- Type 2 AC matches OCM IDs 25 and 1036; CCS Type 2 ID 33 is not counted as Type 2 AC.
- GB/T AC (IDs 1038/1039) and GB/T DC (ID 1040) are separate filters.
- India 15A / LECCS is a text-label-only filter because OCM's published reference list has no dedicated Indian 15A ConnectionType ID. Generic 3-pin / CEE records are not guessed to be 15A.
- BS1363 3-pin 13A is shown separately; it is not mislabeled as an Indian 15A socket.
- Unknown or unreported connector types remain visible under All connectors, not in a guessed specific category.

Counts reflect the currently loaded OCM search results and selected radius, not every station in the region. A zero count means the returned data contains no explicitly matching connector record.

Reference: Open Charge Map archived reference data lists the connector IDs and names. See https://github.com/openchargemap/ocm-data/blob/master/reference.json .
