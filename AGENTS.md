# VoltYatra engineering guardrails

## Start with the existing system
- Read `README.md`, `frontend/src/App.jsx`, `frontend/src/api.js`, the affected component, and the matching FastAPI route before changing behaviour.
- Keep the existing React + Vite frontend, FastAPI backend, SQLite database, and single-process deployment. Do not introduce a second app shell or duplicate planner.
- Preserve endpoint paths and response keys unless a migration is explicitly requested.

## Product contracts
- Plan a Trip owns trip inputs, route alternatives, battery reserve and stop selection.
- The Garage owns vehicle discovery and vehicle-specific media.
- The Command Centre owns the four operations modules: station trust/freshness, EV cost/green intelligence, Edge monitoring, and the live mobility dashboard.
- Vehicle selection must use the backend vehicle ID as the shared key. Do not maintain independent, conflicting catalogues of vehicle names or battery sizes.
- Provider timestamps must retain their meaning. An OCM status-update date is not a field inspection date.
- Directory presence is not live availability. Label estimates, user reports, simulations, and measured telemetry separately.
- Connector compatibility must use explicit connector IDs or normalized provider labels. Never infer 15A from a generic three-pin socket.

## Engineering quality
- Avoid new dependencies unless a concrete need and compatibility check justify them.
- Keep external media failures graceful with a local fallback; include source credit for third-party media.
- Do not make public Overpass requests in unbounded parallel fan-out. Use bounded concurrency and cache.
- Keep keyboard access, visible focus, reduced-motion support, responsive layouts, and accessible modal close behaviour.
- Do not log API keys or include `.env` in commits or ZIP releases.

## Required checks before calling a change complete
1. `python -m pytest -q` from `backend`.
2. `npm ci` and `npm run build` from `frontend`.
3. Exercise the affected UI path and API response shape.
4. Report exactly what changed and which checks did or did not run.
