@echo off
REM PlantPulse — Windows entrypoint (mirrors Makefile targets)
REM Usage: make.bat setup
REM For hosts file edits, run from an Administrator Command Prompt / PowerShell.

setlocal
set "ROOT=%~dp0"
set "CMD=%~1"
if "%CMD%"=="" set "CMD=help"

if /I "%CMD%"=="help" goto :help
if /I "%CMD%"=="deps" set "CMD=check"

powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT%scripts\local-setup.ps1" %CMD%
exit /b %ERRORLEVEL%

:help
echo PlantPulse local targets
echo.
echo   make.bat setup      Full setup: env, Postgres, Redis, hosts, start, signup
echo   make.bat start      Start API + worker
echo   make.bat stop       Stop API + worker
echo   make.bat signup     Signup/activate + hosts
echo   make.bat hosts      Add hosts entry (Administrator required)
echo   make.bat frontend   npm install + Vite
echo   make.bat status     Health check
echo   make.bat check      Prerequisites
echo.
echo Overrides ^(PowerShell^):
echo   $$env:ACCOUNT_DOMAIN="myco"; .\make.bat setup
echo.
echo macOS/Linux: make setup
exit /b 0
