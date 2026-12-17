@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Windows\Instalar.ps1"
if errorlevel 1 (pause & exit /b 1)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Windows\Configurar-Updater.ps1"
pause
