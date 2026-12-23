@echo off
setlocal
cd /d "%~dp0frontend"
echo ==========================================
echo       VOLTYATRA FRONTEND - PORT 5173
echo ==========================================
where node >nul 2>&1
if errorlevel 1 (echo [ERROR] Node.js is missing or not on PATH.& pause & exit /b 1)
where npm >nul 2>&1
if errorlevel 1 (echo [ERROR] npm is missing or not on PATH.& pause & exit /b 1)
if not exist "node_modules\vite\bin\vite.js" (
  echo [SETUP] Installing frontend packages. Internet is required for first setup...
  call npm ci --no-audit --no-fund
  if errorlevel 1 goto error
)
echo.
echo Website: http://localhost:5173
echo API proxy: http://127.0.0.1:8001
call npm run dev -- --host 127.0.0.1
if errorlevel 1 goto error
exit /b 0
:error
echo [ERROR] Frontend startup failed. See the message above.
pause
exit /b 1
