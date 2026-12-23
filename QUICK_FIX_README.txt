VoltYatra quick fix
===================

This package separates trip-estimate errors from CSV-validation errors, checks CSV headers in the browser, and configures the Vite API proxy to backend port 8001.

Run backend (Terminal 1):
  cd VoltYatra\backend
  .\.venv\Scripts\Activate.ps1
  python -m uvicorn app.main:app --host 127.0.0.1 --port 8001

Run frontend (Terminal 2):
  cd VoltYatra\frontend
  npm install
  npm run dev

Open http://localhost:5173

For ordinary trip estimates, do NOT upload a CSV. The CSV is only for the separate Model validation section. For validation, select the original published dataset.csv, not JAC_IEV40_upload_guide.csv. The browser now checks required headers before sending the file.
