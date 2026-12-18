@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js not found. Install Node.js 20+ and reopen this window.
  exit /b 1
)

if not exist "node_modules\" (
  echo Installing dependencies...
  call npm install
  if errorlevel 1 exit /b 1
)

echo.
echo KANJI MASTER listens on 0.0.0.0:5173
echo On this PC:   http://127.0.0.1:5173
echo On LAN/iPad:  http://YOUR-PC-IP:5173
echo.
echo If the iPad cannot connect, allow inbound TCP 5173 in Windows Firewall:
echo   netsh advfirewall firewall add rule name="KANJI MASTER Vite 5173" dir=in action=allow protocol=TCP localport=5173
echo.
call npm start
