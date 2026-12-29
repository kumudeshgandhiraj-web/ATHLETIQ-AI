@echo off
title ATHLETIQ AI - Sports Intelligence Platform

cd /d "%~dp0"

echo ==========================================
echo       ATHLETIQ AI - REAL PLATFORM
echo ==========================================
echo.

python --version

echo.
echo Installing required backend package...
python -m pip install -r requirements.txt

if errorlevel 1 (
    echo.
    echo Package installation failed.
    pause
    exit /b 1
)

echo.
echo Starting ATHLETIQ AI...
echo.

python app.py

pause