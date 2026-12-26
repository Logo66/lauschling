@echo off
rem Startet Lauschling zum Ausprobieren. Einfach doppelklicken.
rem Haengt ein Android-Handy am USB-Kabel, oeffnet sich die App dort. Sonst hier am Laptop.
setlocal enabledelayedexpansion
cd /d "%~dp0"
set "PATH=%ProgramFiles%\nodejs;%PATH%"
set "ADB=%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe"
set "SEITE=http://localhost:5173/"

start "Lauschling (offen lassen)" /min cmd /c npm.cmd start

set VERSUCHE=0
:warten
curl.exe -s -o nul http://127.0.0.1:5173/ && goto bereit
set /a VERSUCHE+=1
if %VERSUCHE% geq 20 (
  echo Die App startet nicht. Schick Claude eine Meldung.
  exit /b 1
)
ping -n 2 127.0.0.1 >nul
goto warten

:bereit
set GEFUNDEN=0
if exist "%ADB%" for /f "skip=1 tokens=1,2" %%a in ('"%ADB%" devices') do (
  if "%%b"=="device" (
    set GEFUNDEN=1
    "%ADB%" -s %%a reverse tcp:5173 tcp:5173 >nul
    "%ADB%" -s %%a shell am start -a android.intent.action.VIEW -d %SEITE% com.android.chrome >nul
    echo Geoeffnet auf dem Handy %%a
  )
  if "%%b"=="unauthorized" echo Handy %%a: Bitte dort USB-Debugging erlauben und nochmal starten.
)
if !GEFUNDEN!==0 (
  echo Kein Handy am Kabel gefunden. Die App oeffnet sich hier am Laptop.
  start "" %SEITE%
)
