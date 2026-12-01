@echo off
setlocal
cd /d "%~dp0"

echo Stopping old processes...
taskkill /IM node.exe /F >nul 2>&1
taskkill /IM cloudflared_run.exe /F >nul 2>&1
taskkill /IM cloudflared.exe /F >nul 2>&1
timeout /t 2 /nobreak >nul

echo.
echo ==========================================
echo   Platinum Fitness - Start
echo ==========================================
echo.

REM Read BOT_TOKEN from .env file
if exist .env (
    for /f "tokens=1,2 delims==" %%a in ('type .env ^| findstr /b "BOT_TOKEN"') do (
        set %%a=%%b
    )
    echo [INFO] BOT_TOKEN loaded from .env
) else (
    echo [WARN] .env file not found
)

cmd /c "node launcher.js"
pause
