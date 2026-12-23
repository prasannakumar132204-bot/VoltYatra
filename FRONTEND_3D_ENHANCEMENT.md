# VoltYatra Edge Command Centre UI Enhancement

This update preserves the existing trip planner, route engine, Open Charge Map integration,
connector filters, reports, ledger and Edge Telemetry API.

## UI additions
- 3D-style animated Edge command-centre hero built with CSS (no new runtime dependency).
- Responsive telemetry metric tiles.
- Interactive charger LED/display test bench with Green / Amber / Red states.
- Camera preview frame with live HUD styling.
- Responsive layouts for phone and desktop.

## Camera demo workflow
1. Open Edge Telemetry on the laptop and leave the Camera Test Bench visible.
2. Open the same Edge Telemetry page over the HTTPS tunnel on the OnePlus.
3. Start the OnePlus rear camera and point it at the laptop's simulated charger panel.
4. Switch the laptop panel between Green, Amber and Red to demonstrate a physical optical input.
5. In this build, an operator still confirms the state in the observation form and submits it.

## Honest prototype boundaries
The camera preview is live, but the browser does not yet run computer vision on its frames.
The LED test bench is a visual target for a camera demonstration, not an AI detector.
Automatic LED classification, blinking-pattern detection, OCR, queue vision, authentication,
camera heartbeat and verified electrical measurements are not implemented in this update.
Solar share remains operator-reported. Treat red observations as operational alerts requiring
operator confirmation, not electrical safety certification.

## Build
Run `npm install` and `npm run build` in `frontend`. The current environment did not have
a complete Vite dependency installation available to validate a production build.
