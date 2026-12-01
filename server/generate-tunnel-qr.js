const fs = require('fs');
const path = require('path');
const qr = require('qrcode-terminal');

const logPath = path.join(__dirname, 'cloudflared.log');

const MAX_WAIT_MS = 120_000; // максимум 2 минуты ожидания
const INTERVAL_MS = 2_000;   // проверяем каждые 2 секунды

function findUrl() {
  if (!fs.existsSync(logPath)) return null;
  const lines = fs.readFileSync(logPath, 'utf-8').split(/\r?\n/).reverse();
  for (const line of lines) {
    // Ищем публичный URL туннеля cloudflared
    const match = line.match(/https:\/\/[a-z0-9\-]+\.trycloudflare\.com/i);
    if (match) return match[0];
  }
  return null;
}

console.log('⏳ Ожидаю URL туннеля cloudflared...');

let elapsed = 0;
const timer = setInterval(() => {
  const url = findUrl();
  if (url) {
    clearInterval(timer);
    console.log('\n✅ Tunnel URL найден:', url);
    console.log('📱 QR-код для перехода на сайт:\n');
    qr.generate(url, { small: true });
    console.log('\n🌐 Откройте:', url);
  } else {
    elapsed += INTERVAL_MS;
    if (elapsed >= MAX_WAIT_MS) {
      clearInterval(timer);
      console.error('❌ Timeout: URL туннеля не найден в cloudflared.log за 2 минуты.');
      process.exit(1);
    }
    process.stdout.write('.');
  }
}, INTERVAL_MS);