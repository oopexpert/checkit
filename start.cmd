@echo off
rem Doppelklick-Starter: saubere CheckIt-Umgebung mit zufaelligem Start-Passwort (siehe scripts\start.ps1).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start.ps1" -Open
echo.
pause
