@echo off
title lumadisplay
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo lumadisplay needs Node.js 20 or newer.
  echo Install it from https://nodejs.org/ and then double-click this file again.
  echo.
  pause
  exit /b 1
)

node scripts\launch.mjs %*
set EXITCODE=%ERRORLEVEL%
if not "%EXITCODE%"=="0" (
  echo.
  echo lumadisplay stopped with exit code %EXITCODE%.
  pause
)
exit /b %EXITCODE%
