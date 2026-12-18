@echo off
cd /d "%~dp0"
node offline.mjs --open
if errorlevel 1 pause
