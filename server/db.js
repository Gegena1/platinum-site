const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DB_DIR = path.join(__dirname, '..', 'База данных');
const DB_PATH = path.join(DB_DIR, 'platinum.db');

// Гарантируем что каталог существует (иначе better-sqlite3 крашит сервер)
if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
}

const db = new Database(DB_PATH);

// Оптимизации
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ===== СОЗДАНИЕ ТАБЛИЦ =====
db.exec(`
    CREATE TABLE IF NOT EXISTS registrations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        first_name TEXT NOT NULL,
        last_name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        phone TEXT,
        birthdate TEXT,
        created_at TEXT,
        password_hash TEXT,
        subscription TEXT
    );

    CREATE TABLE IF NOT EXISTS checkins (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        chat_id TEXT NOT NULL,
        token TEXT NOT NULL,
        timestamp TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        email TEXT,
        message TEXT,
        date TEXT,
        read INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS trainers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL,
        specialization TEXT,
        experience TEXT
    );

    CREATE TABLE IF NOT EXISTS trainees (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        trainer_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        phone TEXT,
        plan TEXT,
        trainingsPerWeek INTEGER DEFAULT 0,
        totalTrainings INTEGER DEFAULT 0,
        completedTrainings INTEGER DEFAULT 0,
        status TEXT DEFAULT 'active',
        FOREIGN KEY (trainer_id) REFERENCES trainers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS admins (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        name TEXT NOT NULL,
        role TEXT DEFAULT 'admin',
        created_at TEXT
    );

    CREATE TABLE IF NOT EXISTS payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        plan TEXT NOT NULL,
        amount INTEGER NOT NULL,
        card_last4 TEXT,
        card_holder TEXT,
        status TEXT DEFAULT 'success',
        created_at TEXT NOT NULL,
        subscription_start TEXT NOT NULL,
        subscription_end TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES registrations(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS telegram_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        chat_id TEXT NOT NULL,
        username TEXT,
        first_name TEXT,
        last_name TEXT,
        message TEXT NOT NULL,
        date TEXT NOT NULL,
        read INTEGER DEFAULT 0,
        reply TEXT,
        reply_date TEXT,
        reply_sent INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS training_plans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        trainer_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        exercises TEXT,
        duration_days INTEGER DEFAULT 30,
        difficulty TEXT,
        created_at TEXT,
        FOREIGN KEY (trainer_id) REFERENCES trainers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS saved_cards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        card_last4 TEXT NOT NULL,
        card_holder TEXT,
        expiry_month INTEGER,
        expiry_year INTEGER,
        is_default INTEGER DEFAULT 0,
        created_at TEXT,
        FOREIGN KEY (user_id) REFERENCES registrations(id) ON DELETE CASCADE
    );
`);

// ===== ИДЕМПОТЕНТНАЯ МИГРАЦИЯ =====
// Добавляем password_hash в trainers (если ещё не добавлено).
// Старая колонка `password` (plaintext) остаётся для прозрачной миграции
// при первом успешном входе тренера — см. server.js.
function columnExists(table, column) {
    const rows = db.prepare(`PRAGMA table_info(${table})`).all();
    return rows.some(r => r.name === column);
}

if (!columnExists('trainers', 'password_hash')) {
    db.exec('ALTER TABLE trainers ADD COLUMN password_hash TEXT');
    console.log('[db] migration: added trainers.password_hash');
}

if (!columnExists('trainers', 'phone')) {
    db.exec('ALTER TABLE trainers ADD COLUMN phone TEXT');
    console.log('[db] migration: added trainers.phone');
}

if (!columnExists('trainers', 'created_at')) {
    db.exec('ALTER TABLE trainers ADD COLUMN created_at TEXT');
    console.log('[db] migration: added trainers.created_at');
}

if (!columnExists('registrations', 'subscription_until')) {
    db.exec('ALTER TABLE registrations ADD COLUMN subscription_until TEXT');
    console.log('[db] migration: added registrations.subscription_until');
}

// Сообщения: привязка к пользователю + ответ админа
if (!columnExists('messages', 'user_id')) {
    db.exec('ALTER TABLE messages ADD COLUMN user_id INTEGER');
    console.log('[db] migration: added messages.user_id');
}
if (!columnExists('messages', 'reply')) {
    db.exec('ALTER TABLE messages ADD COLUMN reply TEXT');
    console.log('[db] migration: added messages.reply');
}
if (!columnExists('messages', 'reply_date')) {
    db.exec('ALTER TABLE messages ADD COLUMN reply_date TEXT');
    console.log('[db] migration: added messages.reply_date');
}

// Привязать «осиротевшие» сообщения к пользователям по email (одноразово)
try {
    const linked = db.prepare(`
        UPDATE messages
        SET user_id = (SELECT id FROM registrations WHERE LOWER(registrations.email) = LOWER(messages.email))
        WHERE user_id IS NULL
          AND email IS NOT NULL
          AND email != '—'
          AND EXISTS (SELECT 1 FROM registrations WHERE LOWER(registrations.email) = LOWER(messages.email))
    `).run();
    if (linked.changes > 0) {
        console.log(`[db] migration: linked ${linked.changes} orphan messages to users by email`);
    }
} catch (e) {
    console.warn('[db] migration: link orphan messages failed:', e.message);
}

module.exports = db;

