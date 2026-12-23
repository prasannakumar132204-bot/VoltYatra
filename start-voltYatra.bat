@echo off
setlocal
cd /d "%~dp0"
echo ==========================================
echo       STARTING VOLTYATRA
echo ==========================================
echo Backend:  http://127.0.0.1:8001/docs
echo Frontend: http://localhost:5173
echo.
start "VoltYatra Backend" cmd /k ""%~dp0start-backend.bat""
timeout /t 3 /nobreak >nul
start "VoltYatra Frontend" cmd /k ""%~dp0start-frontend.bat""
timeout /t 5 /nobreak >nul
start "" "http://localhost:5173"
echo Both terminal windows were opened. Keep them running.
