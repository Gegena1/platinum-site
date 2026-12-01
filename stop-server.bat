@echo off
setlocal
echo Останавливаю процессы Platinum...

taskkill /IM node.exe /F >nul 2>&1
taskkill /IM cloudflared_run.exe /F >nul 2>&1
taskkill /IM cloudflared.exe /F >nul 2>&1

echo Готово.
