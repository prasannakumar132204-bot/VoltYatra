@echo off
setlocal
cd /d "%~dp0backend"
echo ==========================================
echo       VOLTYATRA BACKEND - PORT 8001
echo ==========================================
if not exist ".venv\Scripts\python.exe" (
  echo [SETUP] Creating Python virtual environment...
  py -3.11 -m venv .venv 2>nul
  if errorlevel 1 py -3.12 -m venv .venv 2>nul
  if errorlevel 1 python -m venv .venv
)
if not exist ".venv\Scripts\python.exe" (
  echo [ERROR] Python 3.11 or 3.12 was not found. Install Python and enable the Python launcher.
  pause
  exit /b 1
)
call ".venv\Scripts\activate.bat"
if errorlevel 1 goto error
python -m pip install -r requirements.txt
if errorlevel 1 goto error
if not exist ".env" copy ".env.example" ".env" >nul
echo.
echo API documentation: http://127.0.0.1:8001/docs
echo Keep this window open.
echo.
python -m uvicorn app.main:app --host 127.0.0.1 --port 8001
if errorlevel 1 goto error
exit /b 0
:error
echo [ERROR] Backend startup failed. See the message above.
pause
exit /b 1
