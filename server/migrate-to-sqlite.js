const fs = require('fs');
const path = require('path');
const db = require('./db');

const DATA_DIR = path.join(__dirname, '..', 'База данных');

function loadJSON(filePath) {
    try {
        if (!fs.existsSync(filePath)) return [];
        let raw = fs.readFileSync(filePath, 'utf-8');
        if (raw.charCodeAt(0) === 0xFEFF) raw = raw.slice(1);
        raw = raw.trim();
        if (!raw) return [];
        const data = JSON.parse(raw);
        return Array.isArray(data) ? data : [];
    } catch (e) {
        console.error('Ошибка чтения', filePath, e.message);
        return [];
    }
}

console.log('🔄 Начало миграции JSON → SQLite...\n');

// ===== REGISTRATIONS =====
const regFile = path.join(DATA_DIR, 'registrations.json');
const users = loadJSON(regFile);
if (users.length) {
    const insert = db.prepare(`INSERT OR IGNORE INTO registrations (id, first_name, last_name, email, phone, birthdate, created_at, password_hash, subscription) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const tx = db.transaction(() => {
        for (const u of users) {
            insert.run(u.id, u.first_name || '', u.last_name || '', (u.email || '').toLowerCase(), u.phone || '', u.birthdate || '', u.created_at || '', u.password_hash || '', u.subscription || null);
        }
    });
    tx();
    console.log(`✅ Registrations: ${users.length} записей`);
} else {
    console.log('⚠️ Registrations: файл пуст или не найден');
}

// ===== CHECKINS =====
const checkFile = path.join(DATA_DIR, 'checkins.json');
const checkins = loadJSON(checkFile);
if (checkins.length) {
    const insert = db.prepare(`INSERT INTO checkins (chat_id, token, timestamp) VALUES (?, ?, ?)`);
    const tx = db.transaction(() => {
        for (const c of checkins) {
            insert.run(String(c.chat_id), c.token || '', c.timestamp || '');
        }
    });
    tx();
    console.log(`✅ Checkins: ${checkins.length} записей`);
} else {
    console.log('⚠️ Checkins: файл пуст или не найден');
}

// ===== MESSAGES =====
const msgFile = path.join(DATA_DIR, 'bot_messages.json');
const messages = loadJSON(msgFile);
if (messages.length) {
    const insert = db.prepare(`INSERT OR IGNORE INTO messages (id, name, phone, email, message, date, read) VALUES (?, ?, ?, ?, ?, ?, ?)`);
    const tx = db.transaction(() => {
        for (const m of messages) {
            insert.run(m.id, m.name || '', m.phone || '', m.email || '', m.message || '', m.date || '', m.read ? 1 : 0);
        }
    });
    tx();
    console.log(`✅ Messages: ${messages.length} записей`);
} else {
    console.log('⚠️ Messages: файл пуст или не найден');
}

// ===== TRAINERS + TRAINEES =====
const trainerFile = path.join(DATA_DIR, 'trainers.json');
const trainers = loadJSON(trainerFile);
if (trainers.length) {
    const insertTrainer = db.prepare(`INSERT OR IGNORE INTO trainers (id, name, email, password, specialization, experience) VALUES (?, ?, ?, ?, ?, ?)`);
    const insertTrainee = db.prepare(`INSERT OR IGNORE INTO trainees (id, trainer_id, name, phone, plan, trainingsPerWeek, totalTrainings, completedTrainings, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const tx = db.transaction(() => {
        for (const t of trainers) {
            insertTrainer.run(t.id, t.name || '', t.email || '', t.password || '', t.specialization || '', t.experience || '');
            if (t.trainees && Array.isArray(t.trainees)) {
                for (const tr of t.trainees) {
                    insertTrainee.run(tr.id, t.id, tr.name || '', tr.phone || '', tr.plan || '', tr.trainingsPerWeek || 0, tr.totalTrainings || 0, tr.completedTrainings || 0, tr.status || 'active');
                }
            }
        }
    });
    tx();
    console.log(`✅ Trainers: ${trainers.length} тренеров`);
    const totalTrainees = trainers.reduce((s, t) => s + (t.trainees ? t.trainees.length : 0), 0);
    console.log(`✅ Trainees: ${totalTrainees} подопечных`);
} else {
    console.log('⚠️ Trainers: файл пуст или не найден');
}

console.log('\n✅ Миграция завершена! База данных: База данных/platinum.db');
console.log('Теперь можно удалять JSON файлы.');

