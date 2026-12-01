@echo off
setlocal
cd /d "%~dp0"

echo ==========================================
echo   Настройка окружения
echo ==========================================
echo.

if exist .env (
    echo [INFO] Файл .env уже существует
    echo [INFO] Если хотите перенастроить, удалите .env и запустите этот скрипт снова
    pause
    exit /b
)

echo [1/2] Копирование .env.example в .env...
copy .env.example .env >nul
if errorlevel 1 (
    echo [ERROR] Не удалось скопировать .env.example
    pause
    exit /b 1
)
echo [OK] Файл .env создан
echo.

echo [2/2] Генерация JWT_SECRET...
for /f "delims=" %%i in ('node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"') do set SECRET=%%i

powershell -Command "(Get-Content .env) -replace '^JWT_SECRET=$', 'JWT_SECRET=%SECRET%' | Set-Content .env"

echo [OK] JWT_SECRET сгенерирован и записан в .env
echo.

echo ==========================================
echo   Готово!
echo ==========================================
echo.
echo Теперь откройте .env и заполните:
echo   - ADMIN_EMAIL
echo   - ADMIN_PASSWORD
echo   - BOT_TOKEN (опционально)
echo.
pause
