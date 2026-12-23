# VoltYatra — Eight-feature integration

This upgrade adds a Tamil Nadu EV Network Command Centre (`#command`) to the existing React/FastAPI project.

## Included in the UI
1. Tamil Nadu network command centre: city selector for Chennai, Coimbatore, Tiruchirappalli and Madurai, plus combined search.
2. Connector compatibility directory filters: CCS2, Type 2 AC, CHAdeMO, GB/T, explicit 15A/LECCS and CEE. Unknown data is not guessed. The main trip planner remains the authoritative vehicle-aware route planner.
3. Safe-reach estimator: user-adjustable SOC, reserve and rated range; an estimate only, not live vehicle telemetry or turn-by-turn reachability.
4. Station trust/freshness: derives a label from the provider's lastVerified field; it is not a live operational guarantee.
5. Energy/cost estimator: uses user-selected consumption and tariff assumptions. No unsupported grid-carbon factor is invented.
6. Edge telemetry hand-off: links to the existing camera observation page. Existing camera preview/manual observations are not represented as automatic AI fault recognition.
7. Community reports: existing report workflow remains in the trip planner/ledger for locally known chargers. External directory entries are not falsely shown as reportable against the local seeded database.
8. 3D-inspired command-centre visual layer: animated/orbit city network illustration and responsive dashboard cards, with navigation to the existing map, planner, ledger and edge pages.

## Data behaviour
- City centres: Chennai (13.0827,80.2707), Coimbatore (11.0168,76.9558), Tiruchirappalli (10.7905,78.7047), Madurai (9.9252,78.1198).
- Each city is queried through the project's existing `/api/live-chargers` aggregator. The combined mode merges returned records by provider ID, or rounded coordinates when IDs are absent.
- Search radius is configurable. The 100-record target is a goal, not a synthetic fill count.
- Directory data is not guaranteed live availability. Provider coverage/rate limits can reduce results.

## Run
Copy your private `backend/.env` from your current project into this project's `backend` folder, then run `start-voltYatra.bat` on Windows.

## Verification notes
Python backend modules passed `compileall`. The frontend production build was not run because `npm ci` timed out in the build environment. Run `npm ci` then `npm run build` in `frontend` on your Windows machine before replacing your working folder.
