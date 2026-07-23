@echo off
cd /d "%~dp0"
echo Starting Cosmos Explorer...

where python >nul 2>&1 && (
  start "" "http://localhost:8080"
  echo Open http://localhost:8080 in your browser.
  python -m http.server 8080
  goto :eof
)

where py >nul 2>&1 && (
  start "" "http://localhost:8080"
  echo Open http://localhost:8080 in your browser.
  py -m http.server 8080
  goto :eof
)

where npx >nul 2>&1 && (
  start "" "http://localhost:8080"
  echo Open http://localhost:8080 in your browser.
  npx --yes serve -l 8080
  goto :eof
)

echo.
echo No local server found. Install Python or Node.js, then run start.bat again.
echo.
echo Or open index.html via a local server — ES modules require http:// not file://
echo   python -m http.server 8080
echo   npx serve -l 8080
pause
