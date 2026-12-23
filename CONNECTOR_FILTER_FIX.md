# Open Charge Map connector filter fix

The live charger API may return a null `ConnectionType.Title` while still returning `ConnectionType.ID` (or `ConnectionTypeID`). VoltYatra now resolves the Open Charge Map connector IDs before rendering and filtering.

| Open Charge Map connection type ID | Connector |
|---:|---|
| 2 | CHAdeMO |
| 16 | CEE 3 Pin |
| 25 | Type 2 (Socket Only) |
| 33 | CCS (Type 2) |
| 1036 | Type 2 (Tethered Connector) |

The CCS2 filter matches ID 33; Type 2 matches IDs 25 and 1036; CHAdeMO matches ID 2. Unknown IDs remain unknown and are not guessed into a connector category. The `All connectors` filter continues to show every returned location.

Open Charge Map directory entries do not guarantee real-time connector availability.
