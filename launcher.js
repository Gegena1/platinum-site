const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const http = require('http');

// Загружаем .env
require('dotenv').config({ path: path.join(__dirname, '.env') });

console.log('[launcher] Starting...');

let qr;
try {
    qr = require('qrcode-terminal');
} catch (e) {
    console.error('[launcher] FAILED to load qrcode-terminal:', e.message);
    console.error('[launcher] Run: npm install qrcode-terminal');
    process.exit(1);
}

// ===== PATHS =====
const ROOT = __dirname;
const SERVER_DIR = path.join(ROOT, 'server');
const CF_LOG = path.join(SERVER_DIR, 'cloudflared.log');
const BOT_JS = path.join(ROOT, 'Телеграмм_бот', 'Platinum_bot.js');
const PORT = 3000;

// cloudflared binary
const CF_RUN = path.join(SERVER_DIR, 'cloudflared_run.exe');
const CF_DEFAULT = path.join(SERVER_DIR, 'cloudflared.exe');
const CF_BIN = fs.existsSync(CF_RUN) ? CF_RUN : CF_DEFAULT;

// ===== UTILS =====
function findTunnelUrl() {
    if (!fs.existsSync(CF_LOG)) return null;
    const lines = fs.readFileSync(CF_LOG, 'utf-8').split(/\r?\n/).reverse();
    for (const line of lines) {
        const match = line.match(/https:\/\/[a-z0-9\-]+\.trycloudflare\.com/i);
        if (match) return match[0];
    }
    return null;
}

function resetCloudflaredLog() {
    try {
        fs.writeFileSync(CF_LOG, '', 'utf-8');
        console.log('[launcher] cloudflared.log reset');
    } catch (err) {
        if (err && (err.code === 'EBUSY' || err.code === 'EPERM')) {
            console.log('[launcher] cloudflared.log is busy, continuing without reset');
            return;
        }
        throw err;
    }
}

function waitForServer(cb, tries) {
    tries = tries || 0;
    if (tries > 20) {
        console.log('[ERROR] Server did not start in 20 seconds!');
        process.exit(1);
    }
    const req = http.get('http://localhost:' + PORT, () => { cb(); });
    req.on('error', () => {
        setTimeout(() => waitForServer(cb, tries + 1), 1000);
    });
    req.end();
}

// ===== 1. CLEAR OLD LOG =====
resetCloudflaredLog();

// ===== 2. START WEB SERVER =====
console.log('[launcher] Starting web server on port ' + PORT + '...');
const serverProc = spawn('node', ['server.js'], {
    cwd: SERVER_DIR,
    stdio: ['ignore', 'pipe', 'pipe']
});

serverProc.stdout.on('data', (d) => {
    String(d).split('\n').forEach(line => {
        if (line.trim()) console.log('[server] ' + line);
    });
});
serverProc.stderr.on('data', (d) => {
    String(d).split('\n').forEach(line => {
        if (line.trim()) console.error('[server] ' + line);
    });
});
serverProc.on('exit', (code) => {
    console.log('[ERROR] Server exited with code ' + code);
    process.exit(1);
});

// ===== 3. WAIT FOR SERVER, THEN START TUNNEL =====
waitForServer(() => {
    console.log('[OK] Web server is running on http://localhost:' + PORT);

    // Start cloudflared
    console.log('[launcher] Starting cloudflared tunnel...');
    const cfProc = spawn(CF_BIN, [
        'tunnel', '--url', 'http://localhost:' + PORT,
        '--logfile', CF_LOG, '--loglevel', 'info'
    ], {
        cwd: SERVER_DIR,
        stdio: ['ignore', 'pipe', 'pipe']
    });

    cfProc.stderr.on('data', (d) => {
        String(d).split('\n').forEach(line => {
            if (line.trim()) console.log('[tunnel] ' + line);
        });
    });
    cfProc.on('exit', (code) => {
        console.log('[WARN] Cloudflared exited with code ' + code);
    });

    // ===== 4. WAIT FOR TUNNEL URL, SHOW QR =====
    console.log('[launcher] Waiting for tunnel URL...');
    let elapsed = 0;
    const MAX_WAIT = 120000;
    const INTERVAL = 2000;

    const timer = setInterval(() => {
        const url = findTunnelUrl();
        if (url) {
            clearInterval(timer);
            console.log('');
            console.log('========================================');
            console.log('[OK] Tunnel ready!');
            console.log('[URL] ' + url);
            console.log('========================================');
            console.log('');
            console.log('QR code for site access:');
            console.log('');
            qr.generate(url, { small: true }, (qrText) => {
                console.log(qrText);
                console.log('');
                console.log('========================================');
                console.log('Open in browser: ' + url);
                console.log('========================================');
                console.log('');

                // ===== 5. START BOT =====
                startBot(url);
            });
        } else {
            elapsed += INTERVAL;
            if (elapsed >= MAX_WAIT) {
                clearInterval(timer);
                console.log('[ERROR] Tunnel URL not found in 2 minutes.');
                startBot(null);
            }
            process.stdout.write('.');
        }
    }, INTERVAL);
});

// ===== BOT =====
function startBot(tunnelUrl) {
    if (!fs.existsSync(BOT_JS)) {
        console.log('[WARN] Platinum_bot.js not found, bot not started');
        return;
    }

    const botToken = process.env.BOT_TOKEN;
    if (!botToken) {
        console.log('[WARN] BOT_TOKEN not set, bot not started');
        return;
    }

    console.log('[launcher] Starting Telegram bot...');
    const env = Object.assign({}, process.env, { BOT_TOKEN: botToken });
    if (tunnelUrl) env.TUNNEL_URL = tunnelUrl;

    const botProc = spawn('node', [BOT_JS], {
        cwd: ROOT,
        env: env,
        stdio: ['ignore', 'pipe', 'pipe']
    });

    botProc.stdout.on('data', (d) => {
        String(d).split('\n').forEach(line => {
            if (line.trim()) console.log('[bot] ' + line);
        });
    });
    botProc.stderr.on('data', (d) => {
        String(d).split('\n').forEach(line => {
            if (line.trim()) console.error('[bot] ' + line);
        });
    });
    botProc.on('exit', (code) => {
        console.log('[WARN] Bot exited with code ' + code);
    });

    console.log('[OK] All components running!');
    console.log('[INFO] Press Ctrl+C to stop');
    console.log('');
}

// ===== CLEANUP =====
process.on('SIGINT', () => {
    console.log('[launcher] Stopping...');
    process.exit(0);
});
