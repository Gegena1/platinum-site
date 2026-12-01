// Подгружаем .env (JWT_SECRET, ADMIN_*, BOT_TOKEN и т.д.)
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const express = require('express');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const ROOT_DIR = path.join(__dirname, '..');

// ===== КОНФИГУРАЦИЯ СЕРВЕРА И СЕКРЕТОВ =====
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 32) {
    console.error('\n[FATAL] JWT_SECRET не задан или короче 32 символов.');
    console.error('        Сгенерируйте: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"');
    console.error('        и пропишите в файле .env\n');
    process.exit(1);
}

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@gmail.com').toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const SESSION_TTL = process.env.SESSION_TTL || '7d';
const COOKIE_SECURE = process.env.COOKIE_SECURE === 'true';
const NODE_ENV = process.env.NODE_ENV || 'development';
const COOKIE_NAME = 'platinum_session';
const BCRYPT_ROUNDS = 12;
const SHA256_HEX_RE = /^[a-f0-9]{64}$/i;

// ===== MIDDLEWARE И БЕЗОПАСНОСТЬ =====
app.set('trust proxy', 1);
app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
app.use(express.json({ limit: '200kb' }));
app.use(express.urlencoded({ extended: true, limit: '200kb' }));
app.use(cookieParser());

// Декодирование кириллических URL адресов
app.use((req, res, next) => {
    try {
        req.url = decodeURIComponent(req.url);
    } catch (e) {}
    next();
});

// Логирование запросов в консоль и БД
app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
        const duration = Date.now() - start;
        if (NODE_ENV === 'development') {
            console.log(`[${new Date().toISOString()}] ${req.method} ${req.url} ${res.statusCode} - ${duration}ms`);
        }
    });
    next();
});

// Статические каталоги
app.use('/Страници', express.static(path.join(ROOT_DIR, 'Страници')));
app.use('/Стил', express.static(path.join(ROOT_DIR, 'Стил')));
app.use('/стил', express.static(path.join(ROOT_DIR, 'Стил')));
app.use('/Image', express.static(path.join(ROOT_DIR, 'Image')));
app.use('/image', express.static(path.join(ROOT_DIR, 'Image')));
app.use('/js', express.static(path.join(ROOT_DIR, 'js')));

// Редирект с корня на главную страницу
app.get('/', (req, res) => {
    res.redirect('/Страници/Гланвая.html');
});

// ===== УТИЛИТЫ ПАРОЛЕЙ И ХЭШИРОВАНИЯ =====
async function hashPassword(plain) {
    return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

function legacySha256(text) {
    return crypto.createHash('sha256').update(text, 'utf-8').digest('hex');
}

async function verifyPasswordHash(plain, storedHash) {
    if (!storedHash) return { ok: false, needsRehash: false };
    if (storedHash.startsWith('$2')) {
        const ok = await bcrypt.compare(plain, storedHash);
        return { ok, needsRehash: false };
    }
    if (SHA256_HEX_RE.test(storedHash)) {
        const ok = legacySha256(plain) === storedHash;
        return { ok, needsRehash: ok };
    }
    return { ok: false, needsRehash: false };
}

// ===== JWT И COOKIE МЕНЕДЖМЕНТ =====
function signSession(payload) {
    return jwt.sign(payload, JWT_SECRET, { expiresIn: SESSION_TTL });
}

function setSessionCookie(res, token) {
    res.cookie(COOKIE_NAME, token, {
        httpOnly: true,
        secure: COOKIE_SECURE,
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
        path: '/',
    });
}

function clearSessionCookie(res) {
    res.clearCookie(COOKIE_NAME, { path: '/' });
}

// Извлечение пользователя из сессионного куки
app.use((req, res, next) => {
    const token = req.cookies && req.cookies[COOKIE_NAME];
    if (!token) {
        req.user = null;
        return next();
    }
    try {
        req.user = jwt.verify(token, JWT_SECRET);
    } catch (e) {
        req.user = null;
        clearSessionCookie(res);
    }
    next();
});

// ===== MIDDLEWARE АВТОРИЗАЦИИ И ПРАВ ДОСТУПА =====
function requireAuth(req, res, next) {
    if (!req.user) return res.status(401).json({ error: 'Требуется авторизация в системе' });
    next();
}

function requireAdmin(req, res, next) {
    if (!req.user || req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Доступ разрешен только администраторам' });
    }
    next();
}

function requireTrainerOrAdmin(req, res, next) {
    if (!req.user || (req.user.role !== 'admin' && req.user.role !== 'trainer')) {
        return res.status(403).json({ error: 'Доступ разрешен тренерам и администраторам' });
    }
    next();
}

function requireSelfOrAdmin(req, res, next) {
    if (!req.user) return res.status(401).json({ error: 'Требуется авторизация' });
    if (req.user.role === 'admin') return next();
    const targetId = Number(req.params.id);
    if ((req.user.role === 'user' || req.user.role === 'trainer') && req.user.id === targetId) return next();
    return res.status(403).json({ error: 'Отсутствуют права на выполнение операции' });
}

// ===== ИНИЦИАЛИЗАЦИЯ БАЗЫ ДАННЫХ И СТРУКТУРЫ =====
function initDatabaseSchema() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS registrations (
                                                     id INTEGER PRIMARY KEY AUTOINCREMENT,
                                                     first_name TEXT NOT NULL,
                                                     last_name TEXT NOT NULL,
                                                     email TEXT UNIQUE NOT NULL,
                                                     phone TEXT NOT NULL,
                                                     birthdate TEXT,
                                                     created_at TEXT NOT NULL,
                                                     password_hash TEXT NOT NULL,
                                                     subscription TEXT DEFAULT NULL,
                                                     subscription_until TEXT DEFAULT NULL,
                                                     status TEXT DEFAULT 'active'
        );

        CREATE TABLE IF NOT EXISTS admins (
                                              id INTEGER PRIMARY KEY AUTOINCREMENT,
                                              email TEXT UNIQUE NOT NULL,
                                              password_hash TEXT NOT NULL,
                                              name TEXT NOT NULL,
                                              role TEXT DEFAULT 'admin',
                                              created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS trainers (
                                                id INTEGER PRIMARY KEY AUTOINCREMENT,
                                                name TEXT NOT NULL,
                                                email TEXT UNIQUE NOT NULL,
                                                password TEXT DEFAULT '',
                                                password_hash TEXT NOT NULL,
                                                specialization TEXT,
                                                experience TEXT,
                                                phone TEXT,
                                                created_at TEXT NOT NULL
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
                                                FOREIGN KEY(trainer_id) REFERENCES trainers(id) ON DELETE CASCADE
            );

        CREATE TABLE IF NOT EXISTS training_plans (
                                                      id INTEGER PRIMARY KEY AUTOINCREMENT,
                                                      trainer_id INTEGER NOT NULL,
                                                      name TEXT NOT NULL,
                                                      description TEXT,
                                                      exercises TEXT,
                                                      duration_days INTEGER DEFAULT 30,
                                                      difficulty TEXT,
                                                      created_at TEXT NOT NULL,
                                                      FOREIGN KEY(trainer_id) REFERENCES trainers(id) ON DELETE CASCADE
            );

        CREATE TABLE IF NOT EXISTS messages (
                                                id INTEGER PRIMARY KEY AUTOINCREMENT,
                                                user_id INTEGER,
                                                name TEXT NOT NULL,
                                                phone TEXT NOT NULL,
                                                email TEXT NOT NULL,
                                                message TEXT NOT NULL,
                                                date TEXT NOT NULL,
                                                read INTEGER DEFAULT 0,
                                                reply TEXT DEFAULT NULL,
                                                reply_date TEXT DEFAULT NULL
        );

        CREATE TABLE IF NOT EXISTS payments (
                                                id INTEGER PRIMARY KEY AUTOINCREMENT,
                                                user_id INTEGER NOT NULL,
                                                plan TEXT NOT NULL,
                                                amount INTEGER NOT NULL,
                                                card_last4 TEXT NOT NULL,
                                                card_holder TEXT,
                                                status TEXT DEFAULT 'success',
                                                created_at TEXT NOT NULL,
                                                subscription_start TEXT NOT NULL,
                                                subscription_end TEXT NOT NULL,
                                                FOREIGN KEY(user_id) REFERENCES registrations(id) ON DELETE CASCADE
            );

        CREATE TABLE IF NOT EXISTS saved_cards (
                                                   id INTEGER PRIMARY KEY AUTOINCREMENT,
                                                   user_id INTEGER NOT NULL,
                                                   card_last4 TEXT NOT NULL,
                                                   card_holder TEXT,
                                                   expiry_month INTEGER,
                                                   expiry_year INTEGER,
                                                   is_default INTEGER DEFAULT 0,
                                                   created_at TEXT NOT NULL,
                                                   FOREIGN KEY(user_id) REFERENCES registrations(id) ON DELETE CASCADE
            );

        CREATE TABLE IF NOT EXISTS checkins (
                                                id INTEGER PRIMARY KEY AUTOINCREMENT,
                                                chat_id TEXT NOT NULL,
                                                token TEXT NOT NULL,
                                                timestamp TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS telegram_messages (
                                                         id INTEGER PRIMARY KEY AUTOINCREMENT,
                                                         chat_id TEXT NOT NULL,
                                                         username TEXT,
                                                         first_name TEXT,
                                                         last_name TEXT,
                                                         message TEXT NOT NULL,
                                                         date TEXT NOT NULL,
                                                         reply TEXT DEFAULT NULL,
                                                         reply_date TEXT DEFAULT NULL,
                                                         read INTEGER DEFAULT 0,
                                                         reply_sent INTEGER DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS schedule (
                                                id INTEGER PRIMARY KEY AUTOINCREMENT,
                                                title TEXT NOT NULL,
                                                trainer_id INTEGER,
                                                room TEXT,
                                                start_time TEXT NOT NULL,
                                                end_time TEXT NOT NULL,
                                                day_of_week INTEGER NOT NULL,
                                                max_capacity INTEGER DEFAULT 20
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
                                                  id INTEGER PRIMARY KEY AUTOINCREMENT,
                                                  user_id INTEGER,
                                                  role TEXT,
                                                  action TEXT NOT NULL,
                                                  details TEXT,
                                                  ip_address TEXT,
                                                  timestamp TEXT NOT NULL
        );
    `);
}

initDatabaseSchema();

// Запись в системный аудит
function logAudit(userId, role, action, details, req) {
    try {
        const ip = req ? (req.headers['x-forwarded-for'] || req.socket.remoteAddress) : 'system';
        db.prepare(`
            INSERT INTO audit_logs (user_id, role, action, details, ip_address, timestamp)
            VALUES (?, ?, ?, ?, ?, ?)
        `).run(userId || null, role || 'system', action, JSON.stringify(details || {}), ip, new Date().toISOString());
    } catch (err) {
        console.error('[audit_log] Error:', err);
    }
}

// Автоматическое создание главного администратора
async function ensureAdminUser() {
    const adminHash = await hashPassword(ADMIN_PASSWORD);

    const existingAdmin = db.prepare('SELECT * FROM admins WHERE LOWER(email) = ?').get(ADMIN_EMAIL);
    if (!existingAdmin) {
        db.prepare('INSERT INTO admins (email, password_hash, name, role, created_at) VALUES (?, ?, ?, ?, ?)')
            .run(ADMIN_EMAIL, adminHash, 'Главный Администратор', 'admin', new Date().toISOString());
        console.log(`[admin] Успешно создан аккаунт админа: ${ADMIN_EMAIL}`);
    }

    const existingUser = db.prepare('SELECT * FROM registrations WHERE LOWER(email) = ?').get(ADMIN_EMAIL);
    if (!existingUser) {
        db.prepare('INSERT INTO registrations (first_name, last_name, email, phone, birthdate, created_at, password_hash) VALUES (?, ?, ?, ?, ?, ?, ?)')
            .run('Admin', 'Platinum', ADMIN_EMAIL, '+996000000000', '2000-01-01', new Date().toISOString(), adminHash);
    } else if (!existingUser.password_hash || (!existingUser.password_hash.startsWith('$2') && !SHA256_HEX_RE.test(existingUser.password_hash))) {
        db.prepare('UPDATE registrations SET password_hash = ? WHERE id = ?').run(adminHash, existingUser.id);
    }
}

ensureAdminUser().catch(err => {
    console.error('[admin] Ошибка при создании администратора:', err);
});

// ===== МАРШРУТЫ ОГРАНИЧЕНИЯ ИНТЕНСИВНОСТИ (RATE LIMITS) =====
const loginLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Слишком много попыток входа. Попробуйте снова через минуту.' },
});

const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Превышен лимит регистраций с вашего IP-адреса. Попробуйте позже.' },
});

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Слишком много запросов к API. Подождите немного.' }
});

app.use('/api/', apiLimiter);

// ===== СТРАНИЦА АДМИНИСТРАТОРА =====
app.get('/admin', requireAdmin, (req, res) => {
    res.sendFile(path.join(ROOT_DIR, 'Страници', 'admin.html'));
});

// ===== API: РЕГИСТРАЦИЯ ПОЛЬЗОВАТЕЛЕЙ =====
app.post('/api/register', registerLimiter, async (req, res) => {
    try {
        const { firstName, lastName, email, phone, birthdate, password } = req.body;

        if (!firstName || !lastName || !email || !phone || !birthdate || !password) {
            return res.status(400).json({ error: 'Заполните все обязательные поля' });
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({ error: 'Некорректный формат E-mail' });
        }
        if (String(password).length < 8) {
            return res.status(400).json({ error: 'Минимальная длина пароля — 8 символов' });
        }

        const emailLower = String(email).trim().toLowerCase();
        if (db.prepare('SELECT id FROM registrations WHERE LOWER(email) = ?').get(emailLower)) {
            return res.status(409).json({ error: 'Пользователь с таким E-mail уже зарегистрирован' });
        }

        const hash = await hashPassword(password);
        const result = db.prepare(
            `INSERT INTO registrations (first_name, last_name, email, phone, birthdate, created_at, password_hash)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(
            String(firstName).trim().slice(0, 80),
            String(lastName).trim().slice(0, 80),
            emailLower,
            String(phone).trim().slice(0, 50),
            String(birthdate).slice(0, 20),
            new Date().toISOString(),
            hash
        );

        const userId = result.lastInsertRowid;
        const token = signSession({ id: userId, email: emailLower, role: 'user' });
        setSessionCookie(res, token);

        logAudit(userId, 'user', 'USER_REGISTER', { email: emailLower }, req);

        res.json({
            success: true,
            user: {
                id: userId,
                first_name: String(firstName).trim(),
                last_name: String(lastName).trim(),
                email: emailLower,
                role: 'user',
            }
        });
    } catch (err) {
        console.error('[register] Ошибка при регистрации:', err);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

// ===== API: ЕДИНЫЙ МАРШРУТ АВТОРИЗАЦИИ (LOGIN) =====
app.post('/api/login', loginLimiter, async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) return res.status(400).json({ error: 'Укажите E-mail и пароль' });

        const emailLower = String(email).trim().toLowerCase();

        // 1. Проверка таблицы ТРЕНЕРОВ
        const trainer = db.prepare('SELECT * FROM trainers WHERE LOWER(email) = ?').get(emailLower);
        if (trainer) {
            let verified = false;
            if (trainer.password_hash) {
                verified = await bcrypt.compare(password, trainer.password_hash);
            }
            if (!verified && trainer.password && trainer.password === password) {
                verified = true;
                const newHash = await hashPassword(password);
                db.prepare('UPDATE trainers SET password_hash = ?, password = ? WHERE id = ?').run(newHash, '', trainer.id);
            }

            if (verified) {
                const trainees = db.prepare('SELECT * FROM trainees WHERE trainer_id = ?').all(trainer.id);
                const token = signSession({ id: trainer.id, email: trainer.email, role: 'trainer' });
                setSessionCookie(res, token);

                logAudit(trainer.id, 'trainer', 'USER_LOGIN', { email: emailLower }, req);

                return res.json({
                    success: true,
                    isTrainer: true,
                    trainer: {
                        id: trainer.id,
                        name: trainer.name,
                        email: trainer.email,
                        specialization: trainer.specialization,
                        experience: trainer.experience,
                        trainees,
                        role: 'trainer',
                    }
                });
            }
        }

        // 2. Проверка таблицы АДМИНИСТРАТОРОВ
        const admin = db.prepare('SELECT * FROM admins WHERE LOWER(email) = ?').get(emailLower);
        if (admin) {
            const verify = await verifyPasswordHash(password, admin.password_hash);
            if (verify.ok) {
                if (verify.needsRehash) {
                    const newHash = await hashPassword(password);
                    db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').run(newHash, admin.id);
                }

                const token = signSession({ id: admin.id, email: admin.email, role: 'admin' });
                setSessionCookie(res, token);

                logAudit(admin.id, 'admin', 'ADMIN_LOGIN', { email: emailLower }, req);

                return res.json({
                    success: true,
                    user: {
                        id: admin.id,
                        first_name: admin.name || 'Администратор',
                        last_name: '',
                        email: admin.email,
                        role: 'admin',
                    }
                });
            }
        }

        // 3. Проверка таблицы КЛИЕНТОВ (REGISTRATIONS)
        const user = db.prepare('SELECT * FROM registrations WHERE LOWER(email) = ?').get(emailLower);
        if (!user) return res.status(401).json({ error: 'Неверный E-mail или пароль' });

        const verifyUser = await verifyPasswordHash(password, user.password_hash);
        if (!verifyUser.ok) return res.status(401).json({ error: 'Неверный E-mail или пароль' });

        if (verifyUser.needsRehash) {
            const newHash = await hashPassword(password);
            db.prepare('UPDATE registrations SET password_hash = ? WHERE id = ?').run(newHash, user.id);
        }

        const token = signSession({ id: user.id, email: user.email, role: 'user' });
        setSessionCookie(res, token);

        logAudit(user.id, 'user', 'USER_LOGIN', { email: emailLower }, req);

        res.json({
            success: true,
            user: {
                id: user.id,
                first_name: user.first_name,
                last_name: user.last_name,
                email: user.email,
                role: 'user',
            }
        });
    } catch (err) {
        console.error('[login] Ошибка авторизации:', err);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

// ===== API: ВЫХОД ИЗ СИСТЕМЫ =====
app.post('/api/logout', (req, res) => {
    if (req.user) {
        logAudit(req.user.id, req.user.role, 'USER_LOGOUT', {}, req);
    }
    clearSessionCookie(res);
    res.json({ success: true });
});

// ===== API: ПОЛУЧЕНИЕ СЕССИИ ТЕКУЩЕГО ПОЛЬЗОВАТЕЛЯ =====
app.get('/api/me', (req, res) => {
    if (!req.user) return res.status(401).json({ error: 'Не авторизован' });

    if (req.user.role === 'trainer') {
        const t = db.prepare('SELECT id, name, email, specialization, experience, phone FROM trainers WHERE id = ?').get(req.user.id);
        if (!t) {
            clearSessionCookie(res);
            return res.status(401).json({ error: 'Сессия недействительна' });
        }
        const trainees = db.prepare('SELECT * FROM trainees WHERE trainer_id = ?').all(t.id);
        return res.json({ role: 'trainer', trainer: { ...t, trainees } });
    }

    if (req.user.role === 'admin') {
        const a = db.prepare('SELECT id, name, email, role FROM admins WHERE id = ?').get(req.user.id);
        if (!a) {
            clearSessionCookie(res);
            return res.status(401).json({ error: 'Сессия недействительна' });
        }
        return res.json({ role: 'admin', user: { id: a.id, first_name: a.name, last_name: '', email: a.email, role: 'admin' } });
    }

    const u = db.prepare('SELECT * FROM registrations WHERE id = ?').get(req.user.id);
    if (!u) {
        clearSessionCookie(res);
        return res.status(401).json({ error: 'Сессия недействительна' });
    }
    const { password_hash, ...safe } = u;
    res.json({ role: req.user.role, user: { ...safe, role: req.user.role } });
});

// ===== API: УПРАВЛЕНИЕ ПОЛЬЗОВАТЕЛЯМИ И ПРОФИЛЕМ =====
app.get('/api/user/:id', requireSelfOrAdmin, (req, res) => {
    const id = Number(req.params.id);
    const user = db.prepare('SELECT * FROM registrations WHERE id = ?').get(id);
    if (!user) return res.status(404).json({ error: 'Пользователь не найден' });
    const { password_hash, ...safeUser } = user;
    res.json(safeUser);
});

app.put('/api/user/:id', requireSelfOrAdmin, (req, res) => {
    const id = Number(req.params.id);
    const user = db.prepare('SELECT * FROM registrations WHERE id = ?').get(id);
    if (!user) return res.status(404).json({ error: 'Пользователь не найден' });

    const { first_name, last_name, email, phone, birthdate, subscription, status } = req.body;

    if (email !== undefined) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({ error: 'Некорректный E-mail адрес' });
        }
        const emailLower = String(email).trim().toLowerCase();
        const dup = db.prepare('SELECT id FROM registrations WHERE LOWER(email) = ? AND id != ?').get(emailLower, id);
        if (dup) return res.status(409).json({ error: 'Данный E-mail уже используется другим аккаунтом' });
    }

    const updates = {};
    if (first_name !== undefined) updates.first_name = String(first_name).trim().slice(0, 80);
    if (last_name !== undefined) updates.last_name = String(last_name).trim().slice(0, 80);
    if (email !== undefined) updates.email = String(email).trim().toLowerCase();
    if (phone !== undefined) updates.phone = String(phone).trim().slice(0, 50);
    if (birthdate !== undefined) updates.birthdate = String(birthdate).slice(0, 20);

    if (subscription !== undefined) {
        if (req.user.role !== 'admin') return res.status(403).json({ error: 'Смену тарифного плана производит только администратор' });
        updates.subscription = ['basic', 'standard', 'premium'].includes(subscription) ? subscription : null;
    }

    if (status !== undefined && req.user.role === 'admin') {
        updates.status = ['active', 'blocked', 'pending'].includes(status) ? status : 'active';
    }

    const keys = Object.keys(updates);
    if (keys.length > 0) {
        const setClause = keys.map(k => `${k} = ?`).join(', ');
        const values = keys.map(k => updates[k]);
        db.prepare(`UPDATE registrations SET ${setClause} WHERE id = ?`).run(...values, id);
        logAudit(req.user.id, req.user.role, 'UPDATE_USER_PROFILE', { targetId: id, updates }, req);
    }

    const updated = db.prepare('SELECT * FROM registrations WHERE id = ?').get(id);
    const { password_hash, ...safeUser } = updated;
    res.json({ success: true, user: safeUser });
});

app.post('/api/user/:id/password', requireSelfOrAdmin, async (req, res) => {
    try {
        const id = Number(req.params.id);
        const { currentPassword, newPassword } = req.body;
        if (!newPassword) return res.status(400).json({ error: 'Введите новый пароль' });
        if (String(newPassword).length < 8) return res.status(400).json({ error: 'Длина нового пароля должна быть от 8 символов' });

        const user = db.prepare('SELECT * FROM registrations WHERE id = ?').get(id);
        if (!user) return res.status(404).json({ error: 'Пользователь не найден' });

        const isAdminActingOnOther = req.user.role === 'admin' && req.user.id !== id;
        if (!isAdminActingOnOther) {
            if (!currentPassword) return res.status(400).json({ error: 'Укажите текущий пароль' });
            const verify = await verifyPasswordHash(currentPassword, user.password_hash);
            if (!verify.ok) return res.status(403).json({ error: 'Неверно указан текущий пароль' });
        }

        const newHash = await hashPassword(newPassword);
        db.prepare('UPDATE registrations SET password_hash = ? WHERE id = ?').run(newHash, id);
        logAudit(req.user.id, req.user.role, 'CHANGE_PASSWORD', { targetId: id }, req);

        res.json({ success: true });
    } catch (err) {
        console.error('[password] Ошибка при смене пароля:', err);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.delete('/api/user/:id', requireSelfOrAdmin, (req, res) => {
    const id = Number(req.params.id);
    const result = db.prepare('DELETE FROM registrations WHERE id = ?').run(id);
    if (result.changes === 0) return res.status(404).json({ error: 'Пользователь не найден' });

    logAudit(req.user.id, req.user.role, 'DELETE_USER', { targetId: id }, req);

    if (req.user.id === id) clearSessionCookie(res);
    res.json({ success: true });
});

// ===== API: АДМИНИСТРАТИВНАЯ ПАНЕЛЬ И УПРАВЛЕНИЕ ПОЛЬЗОВАТЕЛЯМИ =====
app.get('/api/users', requireAdmin, (req, res) => {
    const users = db.prepare('SELECT * FROM registrations ORDER BY id DESC').all();
    res.json(users.map(u => { const { password_hash, ...safe } = u; return safe; }));
});

app.get('/api/admins', requireAdmin, (req, res) => {
    res.json(db.prepare('SELECT id, email, name, role, created_at FROM admins').all());
});

app.post('/api/admins', requireAdmin, async (req, res) => {
    try {
        const { email, password, name } = req.body;
        if (!email || !password || !name) {
            return res.status(400).json({ error: 'Заполните все данные администратора' });
        }
        const emailLower = String(email).trim().toLowerCase();
        if (db.prepare('SELECT id FROM admins WHERE LOWER(email) = ?').get(emailLower)) {
            return res.status(409).json({ error: 'Администратор с таким E-mail уже существует' });
        }
        const hash = await hashPassword(password);
        const result = db.prepare('INSERT INTO admins (email, password_hash, name, role, created_at) VALUES (?, ?, ?, ?, ?)')
            .run(emailLower, hash, String(name).trim(), 'admin', new Date().toISOString());

        logAudit(req.user.id, 'admin', 'CREATE_ADMIN', { newAdminEmail: emailLower }, req);
        res.json({ success: true, adminId: result.lastInsertRowid });
    } catch (err) {
        res.status(500).json({ error: 'Ошибка при создании администратора' });
    }
});

app.delete('/api/admins/:id', requireAdmin, (req, res) => {
    const targetId = Number(req.params.id);
    if (targetId === req.user.id) {
        return res.status(400).json({ error: 'Нельзя удалить собственную учетную запись администратора' });
    }
    const result = db.prepare('DELETE FROM admins WHERE id = ?').run(targetId);
    if (result.changes === 0) return res.status(404).json({ error: 'Администратор не найден' });
    logAudit(req.user.id, 'admin', 'DELETE_ADMIN', { targetId }, req);
    res.json({ success: true });
});

app.get('/api/admin/check/:email', (req, res) => {
    const email = String(req.params.email).toLowerCase();
    const admin = db.prepare('SELECT id, email, name, role FROM admins WHERE LOWER(email) = ?').get(email);
    res.json({ isAdmin: !!admin, admin: admin || null });
});

// Статистика для дашборда админ-панели
app.get('/api/admin/stats', requireAdmin, (req, res) => {
    const totalUsers = db.prepare('SELECT COUNT(*) as count FROM registrations').get().count;
    const activeSubscriptions = db.prepare("SELECT COUNT(*) as count FROM registrations WHERE subscription IS NOT NULL AND subscription_until > datetime('now')").get().count;
    const totalRevenue = db.prepare("SELECT SUM(amount) as sum FROM payments WHERE status = 'success'").get().sum || 0;
    const totalTrainers = db.prepare('SELECT COUNT(*) as count FROM trainers').get().count;
    const unreadMessages = db.prepare('SELECT COUNT(*) as count FROM messages WHERE read = 0').get().count;
    const telegramUnread = db.prepare('SELECT COUNT(*) as count FROM telegram_messages WHERE read = 0').get().count;

    res.json({
        totalUsers,
        activeSubscriptions,
        totalRevenue,
        totalTrainers,
        unreadMessages,
        telegramUnread
    });
});

// Получение системных логов аудита
app.get('/api/admin/logs', requireAdmin, (req, res) => {
    const logs = db.prepare('SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 100').all();
    res.json(logs);
});

// ===== API: ОБРАЩЕНИЯ И СООБЩЕНИЯ КЛИЕНТОВ =====
app.post('/api/messages', requireAuth, (req, res) => {
    try {
        if (req.user.role === 'trainer') {
            return res.status(403).json({ error: 'Отправка сообщений доступна только клиентам фитнес-клуба' });
        }
        const { name, phone, email, message } = req.body || {};
        if (!phone) return res.status(400).json({ error: 'Укажите контактный номер телефона' });

        let fallbackName = '';
        let fallbackEmail = req.user.email || '';
        const u = db.prepare('SELECT first_name, last_name, email FROM registrations WHERE id = ?').get(req.user.id);
        if (u) {
            fallbackName = `${u.first_name || ''} ${u.last_name || ''}`.trim();
            fallbackEmail = u.email || fallbackEmail;
        }

        const cleanName = String(name || fallbackName || 'Аноним').trim().slice(0, 200);
        const cleanPhone = String(phone).trim().slice(0, 50);
        const cleanEmail = String(email || fallbackEmail || '—').trim().slice(0, 200);
        const cleanMessage = String(message || '—').trim().slice(0, 2000);
        const now = new Date().toISOString();

        const userIdForInsert = req.user.id;

        const result = db.prepare(
            'INSERT INTO messages (user_id, name, phone, email, message, date, read) VALUES (?, ?, ?, ?, ?, ?, 0)'
        ).run(userIdForInsert, cleanName, cleanPhone, cleanEmail, cleanMessage, now);

        res.json({
            success: true,
            message: {
                id: result.lastInsertRowid,
                user_id: userIdForInsert,
                name: cleanName,
                phone: cleanPhone,
                email: cleanEmail,
                message: cleanMessage,
                date: now,
                read: false,
                reply: null,
                reply_date: null,
            }
        });
    } catch (e) {
        console.error('[POST /api/messages] Ошибка отправки обращения:', e);
        res.status(500).json({ error: 'Ошибка сервера при отправке сообщения' });
    }
});

app.get('/api/messages/my', requireAuth, (req, res) => {
    const rows = db.prepare('SELECT * FROM messages WHERE user_id = ? ORDER BY date DESC').all(req.user.id);
    res.json(rows.map(m => ({ ...m, read: !!m.read })));
});

app.get('/api/messages', requireAdmin, (req, res) => {
    const messages = db.prepare('SELECT * FROM messages ORDER BY date DESC').all();
    res.json(messages.map(m => ({ ...m, read: !!m.read })));
});

app.put('/api/messages/:id/read', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const result = db.prepare('UPDATE messages SET read = 1 WHERE id = ?').run(id);
    if (result.changes === 0) return res.status(404).json({ error: 'Обращение не найдено' });
    res.json({ success: true });
});

app.post('/api/messages/:id/reply', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const reply = String((req.body && req.body.reply) || '').trim().slice(0, 2000);
    if (!reply) return res.status(400).json({ error: 'Текст ответа не может быть пустым' });

    const result = db.prepare('UPDATE messages SET reply = ?, reply_date = ?, read = 1 WHERE id = ?')
        .run(reply, new Date().toISOString(), id);
    if (result.changes === 0) return res.status(404).json({ error: 'Обращение не найдено' });

    logAudit(req.user.id, 'admin', 'REPLY_MESSAGE', { messageId: id }, req);
    res.json({ success: true });
});

app.delete('/api/messages/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const result = db.prepare('DELETE FROM messages WHERE id = ?').run(id);
    if (result.changes === 0) return res.status(404).json({ error: 'Обращение не найдено' });
    res.json({ success: true });
});

// ===== API: УПРАВЛЕНИЕ ТРЕНЕРАМИ И ИХ ПОДОПЕЧНЫМИ =====
app.get('/api/trainers', (req, res) => {
    const trainers = db.prepare('SELECT id, name, email, specialization, experience, phone FROM trainers').all();
    res.json(trainers);
});

app.post('/api/trainers', requireAdmin, async (req, res) => {
    try {
        const { name, email, password, specialization, experience, phone } = req.body;
        if (!name || !email || !password) {
            return res.status(400).json({ error: 'Укажите имя, e-mail и пароль для тренера' });
        }
        const emailLower = String(email).trim().toLowerCase();
        if (db.prepare('SELECT id FROM trainers WHERE LOWER(email) = ?').get(emailLower)) {
            return res.status(409).json({ error: 'Тренер с таким E-mail уже существует' });
        }
        const hash = await hashPassword(password);
        const result = db.prepare(`
            INSERT INTO trainers (name, email, password, password_hash, specialization, experience, phone, created_at)
            VALUES (?, ?, '', ?, ?, ?, ?, ?)
        `).run(
            String(name).trim(),
            emailLower,
            hash,
            String(specialization || '').trim(),
            String(experience || '').trim(),
            String(phone || '').trim(),
            new Date().toISOString()
        );

        logAudit(req.user.id, 'admin', 'CREATE_TRAINER', { trainerEmail: emailLower }, req);
        res.json({ success: true, trainerId: result.lastInsertRowid });
    } catch (err) {
        res.status(500).json({ error: 'Ошибка сервера при создании тренера' });
    }
});

app.delete('/api/trainers/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const result = db.prepare('DELETE FROM trainers WHERE id = ?').run(id);
    if (result.changes === 0) return res.status(404).json({ error: 'Тренер не найден' });
    logAudit(req.user.id, 'admin', 'DELETE_TRAINER', { trainerId: id }, req);
    res.json({ success: true });
});

app.post('/api/trainer/login', loginLimiter, async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) return res.status(400).json({ error: 'Укажите E-mail и пароль' });

        const emailLower = String(email).trim().toLowerCase();
        const trainer = db.prepare('SELECT * FROM trainers WHERE LOWER(email) = ?').get(emailLower);
        if (!trainer) return res.status(401).json({ error: 'Неверный E-mail или пароль' });

        let verified = false;
        if (trainer.password_hash) verified = await bcrypt.compare(password, trainer.password_hash);
        if (!verified && trainer.password && trainer.password === password) {
            verified = true;
            const newHash = await hashPassword(password);
            db.prepare('UPDATE trainers SET password_hash = ?, password = ? WHERE id = ?').run(newHash, '', trainer.id);
        }
        if (!verified) return res.status(401).json({ error: 'Неверный E-mail или пароль' });

        const trainees = db.prepare('SELECT * FROM trainees WHERE trainer_id = ?').all(trainer.id);
        const token = signSession({ id: trainer.id, email: trainer.email, role: 'trainer' });
        setSessionCookie(res, token);
        res.json({
            success: true,
            trainer: {
                id: trainer.id,
                name: trainer.name,
                email: trainer.email,
                specialization: trainer.specialization,
                experience: trainer.experience,
                trainees,
            }
        });
    } catch (err) {
        console.error('[trainer/login] Ошибка входа тренера:', err);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.get('/api/admin/trainers', requireAdmin, (req, res) => {
    try {
        const trainers = db.prepare(`
            SELECT t.id, t.name, t.email, t.phone, t.specialization, t.experience, t.created_at,
                   (SELECT COUNT(*) FROM trainees WHERE trainer_id = t.id) AS trainees_count
            FROM trainers t
            ORDER BY t.id
        `).all();
        res.json(trainers);
    } catch (err) {
        console.error('[admin/trainers] Ошибка загрузки:', err);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/trainers', requireAdmin, async (req, res) => {
    try {
        const { name, email, password, phone, specialization, experience } = req.body || {};
        const trainerName = String(name || '').trim().slice(0, 120);
        const emailLower = String(email || '').trim().toLowerCase();
        const pass = String(password || '');

        if (!trainerName) return res.status(400).json({ error: 'Укажите имя тренера' });
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower)) {
            return res.status(400).json({ error: 'Некорректный E-mail' });
        }
        if (pass.length < 8) {
            return res.status(400).json({ error: 'Пароль должен быть не менее 8 символов' });
        }

        const emailTaken =
            db.prepare('SELECT id FROM trainers WHERE LOWER(email) = ?').get(emailLower) ||
            db.prepare('SELECT id FROM registrations WHERE LOWER(email) = ?').get(emailLower) ||
            db.prepare('SELECT id FROM admins WHERE LOWER(email) = ?').get(emailLower);
        if (emailTaken) return res.status(400).json({ error: 'Этот E-mail уже используется' });

        const hash = await hashPassword(pass);
        const result = db.prepare(
            `INSERT INTO trainers (name, email, password, password_hash, specialization, experience, phone, created_at)
             VALUES (?, ?, '', ?, ?, ?, ?, ?)`
        ).run(
            trainerName,
            emailLower,
            hash,
            String(specialization || '').trim().slice(0, 200),
            String(experience || '').trim().slice(0, 200),
            String(phone || '').trim().slice(0, 50),
            new Date().toISOString()
        );

        logAudit(req.user.id, 'admin', 'TRAINER_CREATE', { email: emailLower }, req);

        const trainer = db.prepare(
            'SELECT id, name, email, phone, specialization, experience, created_at FROM trainers WHERE id = ?'
        ).get(result.lastInsertRowid);
        res.status(201).json({ success: true, trainer });
    } catch (err) {
        console.error('[admin/trainers] Ошибка создания:', err);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.put('/api/admin/trainers/:id', requireAdmin, async (req, res) => {
    try {
        const id = Number(req.params.id);
        const existing = db.prepare('SELECT id FROM trainers WHERE id = ?').get(id);
        if (!existing) return res.status(404).json({ error: 'Тренер не найден' });

        const { name, email, phone, specialization, experience, newPassword } = req.body || {};
        const trainerName = String(name || '').trim().slice(0, 120);
        const emailLower = String(email || '').trim().toLowerCase();
        const pass = String(newPassword || '');

        if (!trainerName) return res.status(400).json({ error: 'Укажите имя тренера' });
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower)) {
            return res.status(400).json({ error: 'Некорректный E-mail' });
        }
        if (pass && pass.length < 8) {
            return res.status(400).json({ error: 'Пароль должен быть не менее 8 символов' });
        }

        const emailTaken =
            db.prepare('SELECT id FROM trainers WHERE LOWER(email) = ? AND id != ?').get(emailLower, id) ||
            db.prepare('SELECT id FROM registrations WHERE LOWER(email) = ?').get(emailLower) ||
            db.prepare('SELECT id FROM admins WHERE LOWER(email) = ?').get(emailLower);
        if (emailTaken) return res.status(400).json({ error: 'Этот E-mail уже используется' });

        db.prepare(
            `UPDATE trainers SET name = ?, email = ?, phone = ?, specialization = ?, experience = ? WHERE id = ?`
        ).run(
            trainerName,
            emailLower,
            String(phone || '').trim().slice(0, 50),
            String(specialization || '').trim().slice(0, 200),
            String(experience || '').trim().slice(0, 200),
            id
        );

        if (pass) {
            const hash = await hashPassword(pass);
            db.prepare('UPDATE trainers SET password_hash = ?, password = ? WHERE id = ?').run(hash, '', id);
        }

        logAudit(req.user.id, 'admin', 'TRAINER_UPDATE', { id, email: emailLower }, req);

        const trainer = db.prepare(
            'SELECT id, name, email, phone, specialization, experience, created_at FROM trainers WHERE id = ?'
        ).get(id);
        res.json({ success: true, trainer });
    } catch (err) {
        console.error('[admin/trainers] Ошибка обновления:', err);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.delete('/api/admin/trainers/:id', requireAdmin, (req, res) => {
    try {
        const id = Number(req.params.id);
        const trainer = db.prepare('SELECT id, email FROM trainers WHERE id = ?').get(id);
        if (!trainer) return res.status(404).json({ error: 'Тренер не найден' });

        db.prepare('DELETE FROM trainers WHERE id = ?').run(id);
        logAudit(req.user.id, 'admin', 'TRAINER_DELETE', { id, email: trainer.email }, req);
        res.json({ success: true });
    } catch (err) {
        console.error('[admin/trainers] Ошибка удаления:', err);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.get('/api/trainer/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    if (req.user.role !== 'admin' && !(req.user.role === 'trainer' && req.user.id === id)) {
        return res.status(403).json({ error: 'Нет прав на просмотр этих данных' });
    }
    const trainer = db.prepare('SELECT id, name, email, specialization, experience, phone FROM trainers WHERE id = ?').get(id);
    if (!trainer) return res.status(404).json({ error: 'Тренер не найден' });
    const trainees = db.prepare('SELECT * FROM trainees WHERE trainer_id = ?').all(trainer.id);
    res.json({ ...trainer, trainees });
});

app.post('/api/trainer/:id/trainee', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    if (req.user.role !== 'admin' && !(req.user.role === 'trainer' && req.user.id === id)) {
        return res.status(403).json({ error: 'Нет прав на добавление подопечного' });
    }

    const trainer = db.prepare('SELECT id FROM trainers WHERE id = ?').get(id);
    if (!trainer) return res.status(404).json({ error: 'Тренер не найден' });

    const { name, phone, plan, trainingsPerWeek, totalTrainings, status } = req.body || {};
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Укажите имя подопечного' });

    const tpw = Math.max(0, Number(trainingsPerWeek) || 0);
    const total = Math.max(0, Number(totalTrainings) || 0);
    const st = ['active', 'paused', 'completed'].includes(status) ? status : 'active';

    const result = db.prepare(
        `INSERT INTO trainees (trainer_id, name, phone, plan, trainingsPerWeek, totalTrainings, completedTrainings, status)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(id, String(name).trim().slice(0, 200), String(phone || '').slice(0, 50), String(plan || '').slice(0, 200), tpw, total, st);

    const trainee = db.prepare('SELECT * FROM trainees WHERE id = ?').get(result.lastInsertRowid);
    res.json({ success: true, trainee });
});

app.put('/api/trainer/:id/trainee/:traineeId', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const traineeId = Number(req.params.traineeId);
    if (req.user.role !== 'admin' && !(req.user.role === 'trainer' && req.user.id === id)) {
        return res.status(403).json({ error: 'Нет прав на редактирование' });
    }

    const trainer = db.prepare('SELECT id FROM trainers WHERE id = ?').get(id);
    if (!trainer) return res.status(404).json({ error: 'Тренер не найден' });

    const trainee = db.prepare('SELECT * FROM trainees WHERE id = ? AND trainer_id = ?').get(traineeId, id);
    if (!trainee) return res.status(404).json({ error: 'Подопечный не найден' });

    const allowed = ['name', 'phone', 'plan', 'trainingsPerWeek', 'totalTrainings', 'completedTrainings', 'status'];
    const updates = {};
    for (const k of allowed) {
        if (req.body[k] !== undefined) updates[k] = req.body[k];
    }

    if (updates.status && !['active', 'paused', 'completed'].includes(updates.status)) {
        return res.status(400).json({ error: 'Неверный статус' });
    }

    if (updates.trainingsPerWeek !== undefined) updates.trainingsPerWeek = Math.max(0, Number(updates.trainingsPerWeek) || 0);
    if (updates.totalTrainings !== undefined) updates.totalTrainings = Math.max(0, Number(updates.totalTrainings) || 0);
    if (updates.completedTrainings !== undefined) updates.completedTrainings = Math.max(0, Number(updates.completedTrainings) || 0);

    const keys = Object.keys(updates);
    if (keys.length > 0) {
        const setClause = keys.map(k => `${k} = ?`).join(', ');
        const values = keys.map(k => updates[k]);
        db.prepare(`UPDATE trainees SET ${setClause} WHERE id = ?`).run(...values, traineeId);
    }

    const updated = db.prepare('SELECT * FROM trainees WHERE id = ?').get(traineeId);
    res.json({ success: true, trainee: updated });
});

app.delete('/api/trainer/:id/trainee/:traineeId', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const traineeId = Number(req.params.traineeId);
    if (req.user.role !== 'admin' && !(req.user.role === 'trainer' && req.user.id === id)) {
        return res.status(403).json({ error: 'Нет прав на удаление' });
    }
    const trainer = db.prepare('SELECT id FROM trainers WHERE id = ?').get(id);
    if (!trainer) return res.status(404).json({ error: 'Тренер не найден' });

    const result = db.prepare('DELETE FROM trainees WHERE id = ? AND trainer_id = ?').run(traineeId, id);
    if (result.changes === 0) return res.status(404).json({ error: 'Подопечный не найден' });
    res.json({ success: true });
});

// ===== API: ТРЕНИРОВОЧНЫЕ ПЛАНЫ =====
app.get('/api/trainer/:id/plans', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    if (req.user.role !== 'admin' && !(req.user.role === 'trainer' && req.user.id === id)) {
        return res.status(403).json({ error: 'Нет доступа к программам тренировок' });
    }
    const trainer = db.prepare('SELECT id FROM trainers WHERE id = ?').get(id);
    if (!trainer) return res.status(404).json({ error: 'Тренер не найден' });

    const plans = db.prepare('SELECT * FROM training_plans WHERE trainer_id = ? ORDER BY created_at DESC').all(id);
    res.json(plans);
});

app.post('/api/trainer/:id/plan', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    if (req.user.role !== 'admin' && !(req.user.role === 'trainer' && req.user.id === id)) {
        return res.status(403).json({ error: 'Нет прав на создание плана' });
    }
    const trainer = db.prepare('SELECT id FROM trainers WHERE id = ?').get(id);
    if (!trainer) return res.status(404).json({ error: 'Тренер не найден' });

    const { name, description, exercises, duration_days, difficulty } = req.body || {};
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Укажите название тренировочного плана' });

    const result = db.prepare(
        `INSERT INTO training_plans (trainer_id, name, description, exercises, duration_days, difficulty, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
        id,
        String(name).trim().slice(0, 200),
        String(description || '').slice(0, 1000),
        String(exercises || '').slice(0, 2000),
        Math.max(1, Number(duration_days) || 30),
        String(difficulty || 'Средняя').slice(0, 50),
        new Date().toISOString()
    );

    const plan = db.prepare('SELECT * FROM training_plans WHERE id = ?').get(result.lastInsertRowid);
    res.json({ success: true, plan });
});

app.put('/api/trainer/:id/plan/:planId', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const planId = Number(req.params.planId);
    if (req.user.role !== 'admin' && !(req.user.role === 'trainer' && req.user.id === id)) {
        return res.status(403).json({ error: 'Нет прав на изменение плана' });
    }
    const trainer = db.prepare('SELECT id FROM trainers WHERE id = ?').get(id);
    if (!trainer) return res.status(404).json({ error: 'Тренер не найден' });

    const plan = db.prepare('SELECT * FROM training_plans WHERE id = ? AND trainer_id = ?').get(planId, id);
    if (!plan) return res.status(404).json({ error: 'План не найден' });

    const allowed = ['name', 'description', 'exercises', 'duration_days', 'difficulty'];
    const updates = {};
    for (const k of allowed) {
        if (req.body[k] !== undefined) updates[k] = req.body[k];
    }

    const keys = Object.keys(updates);
    if (keys.length > 0) {
        const setClause = keys.map(k => `${k} = ?`).join(', ');
        const values = keys.map(k => updates[k]);
        db.prepare(`UPDATE training_plans SET ${setClause} WHERE id = ?`).run(...values, planId);
    }
    const updated = db.prepare('SELECT * FROM training_plans WHERE id = ?').get(planId);
    res.json({ success: true, plan: updated });
});

app.delete('/api/trainer/:id/plan/:planId', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const planId = Number(req.params.planId);
    if (req.user.role !== 'admin' && !(req.user.role === 'trainer' && req.user.id === id)) {
        return res.status(403).json({ error: 'Нет прав на удаление плана' });
    }
    const trainer = db.prepare('SELECT id FROM trainers WHERE id = ?').get(id);
    if (!trainer) return res.status(404).json({ error: 'Тренер не найден' });

    const result = db.prepare('DELETE FROM training_plans WHERE id = ? AND trainer_id = ?').run(planId, id);
    if (result.changes === 0) return res.status(404).json({ error: 'План не найден' });
    res.json({ success: true });
});

// ===== API: ОПЛАТА И ПЛАТЕЖНЫЕ СИСТЕМЫ =====
const PLAN_PRICES = { basic: 2500, standard: 4500, premium: 7000 };

app.post('/api/payments', requireAuth, (req, res) => {
    try {
        const userId = req.user.id;
        if (req.user.role !== 'user' && req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Оплата доступна только пользователям' });
        }

        const { plan, cardLast4, cardHolder, expiryMonth, expiryYear, saveCard } = req.body;
        if (!plan || !PLAN_PRICES[plan]) {
            return res.status(400).json({ error: 'Выбран неверный тарифный план' });
        }
        if (!cardLast4 || !/^\d{4}$/.test(cardLast4)) {
            return res.status(400).json({ error: 'Укажите последние 4 цифры банковской карты' });
        }

        const user = db.prepare('SELECT * FROM registrations WHERE id = ?').get(userId);
        if (!user) return res.status(404).json({ error: 'Пользователь не найден' });

        const amount = PLAN_PRICES[plan];
        const now = new Date();
        const start = now.toISOString();

        let endBase = now;
        if (user.subscription_until) {
            const existing = new Date(user.subscription_until);
            if (existing > now) endBase = existing;
        }
        const end = new Date(endBase);
        end.setDate(end.getDate() + 30);
        const subscriptionEnd = end.toISOString();

        const payResult = db.prepare(
            `INSERT INTO payments (user_id, plan, amount, card_last4, card_holder, status, created_at, subscription_start, subscription_end)
             VALUES (?, ?, ?, ?, ?, 'success', ?, ?, ?)`
        ).run(userId, plan, amount, String(cardLast4), String(cardHolder || '').slice(0, 100), start, start, subscriptionEnd);

        if (saveCard) {
            const existingCards = db.prepare('SELECT COUNT(*) as count FROM saved_cards WHERE user_id = ?').get(userId);
            const makeDefault = existingCards.count === 0;

            if (makeDefault && existingCards.count > 0) {
                db.prepare('UPDATE saved_cards SET is_default = 0 WHERE user_id = ?').run(userId);
            }

            db.prepare(
                `INSERT INTO saved_cards (user_id, card_last4, card_holder, expiry_month, expiry_year, is_default, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`
            ).run(
                userId,
                String(cardLast4),
                String(cardHolder || '').slice(0, 100),
                expiryMonth ? Number(expiryMonth) : null,
                expiryYear ? Number(expiryYear) : null,
                makeDefault ? 1 : 0,
                new Date().toISOString()
            );
        }

        db.prepare('UPDATE registrations SET subscription = ?, subscription_until = ? WHERE id = ?')
            .run(plan, subscriptionEnd, userId);

        logAudit(userId, req.user.role, 'PURCHASE_SUBSCRIPTION', { plan, amount }, req);

        const updated = db.prepare('SELECT * FROM registrations WHERE id = ?').get(userId);
        const { password_hash, ...safeUser } = updated;

        res.json({
            success: true,
            payment: {
                id: payResult.lastInsertRowid,
                plan,
                amount,
                card_last4: cardLast4,
                card_holder: cardHolder,
                status: 'success',
                created_at: start,
                subscription_start: start,
                subscription_end: subscriptionEnd,
            },
            user: safeUser
        });
    } catch (err) {
        console.error('[payment] Ошибка обработки платежа:', err);
        res.status(500).json({ error: 'Ошибка сервера при проведении платежа' });
    }
});

app.get('/api/payments', requireAuth, (req, res) => {
    if (req.user.role === 'admin') {
        const payments = db.prepare('SELECT payments.*, registrations.first_name, registrations.last_name, registrations.email FROM payments JOIN registrations ON payments.user_id = registrations.id ORDER BY payments.created_at DESC').all();
        return res.json(payments);
    }
    const userId = req.user.id;
    const payments = db.prepare('SELECT * FROM payments WHERE user_id = ? ORDER BY created_at DESC').all(userId);
    res.json(payments);
});

// ===== API: КАРТЫ И ПЛАТЕЖНЫЕ РЕКВИЗИТЫ =====
app.get('/api/cards', requireAuth, (req, res) => {
    const userId = req.user.id;
    const cards = db.prepare('SELECT * FROM saved_cards WHERE user_id = ? ORDER BY is_default DESC, created_at DESC').all(userId);
    res.json(cards);
});

app.post('/api/cards', requireAuth, (req, res) => {
    try {
        const userId = req.user.id;
        const { cardLast4, cardHolder, expiryMonth, expiryYear, isDefault } = req.body;

        if (!cardLast4 || !/^\d{4}$/.test(cardLast4)) {
            return res.status(400).json({ error: 'Некорректный номер карты' });
        }

        const existingCards = db.prepare('SELECT COUNT(*) as count FROM saved_cards WHERE user_id = ?').get(userId);
        const makeDefault = isDefault || existingCards.count === 0;

        if (makeDefault) {
            db.prepare('UPDATE saved_cards SET is_default = 0 WHERE user_id = ?').run(userId);
        }

        const result = db.prepare(
            `INSERT INTO saved_cards (user_id, card_last4, card_holder, expiry_month, expiry_year, is_default, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(
            userId,
            String(cardLast4),
            String(cardHolder || '').slice(0, 100),
            expiryMonth ? Number(expiryMonth) : null,
            expiryYear ? Number(expiryYear) : null,
            makeDefault ? 1 : 0,
            new Date().toISOString()
        );

        const card = db.prepare('SELECT * FROM saved_cards WHERE id = ?').get(result.lastInsertRowid);
        res.json({ success: true, card });
    } catch (err) {
        console.error('[save card] Ошибка сохранения карты:', err);
        res.status(500).json({ error: 'Ошибка при привязке карты' });
    }
});

app.delete('/api/cards/:id', requireAuth, (req, res) => {
    const userId = req.user.id;
    const cardId = Number(req.params.id);

    const card = db.prepare('SELECT * FROM saved_cards WHERE id = ? AND user_id = ?').get(cardId, userId);
    if (!card) return res.status(404).json({ error: 'Карта не найдена' });

    db.prepare('DELETE FROM saved_cards WHERE id = ? AND user_id = ?').run(cardId, userId);

    if (card.is_default) {
        const remaining = db.prepare('SELECT * FROM saved_cards WHERE user_id = ? ORDER BY created_at ASC LIMIT 1').get(userId);
        if (remaining) {
            db.prepare('UPDATE saved_cards SET is_default = 1 WHERE id = ?').run(remaining.id);
        }
    }

    res.json({ success: true });
});

app.put('/api/cards/:id/default', requireAuth, (req, res) => {
    const userId = req.user.id;
    const cardId = Number(req.params.id);

    const card = db.prepare('SELECT * FROM saved_cards WHERE id = ? AND user_id = ?').get(cardId, userId);
    if (!card) return res.status(404).json({ error: 'Карта не найдена' });

    db.prepare('UPDATE saved_cards SET is_default = 0 WHERE user_id = ?').run(userId);
    db.prepare('UPDATE saved_cards SET is_default = 1 WHERE id = ?').run(cardId);

    res.json({ success: true });
});

// ===== API: ЧЕКИНЫ И ПОСЕЩАЕМОСТЬ =====
app.post('/api/checkin', (req, res) => {
    const { chat_id, token } = req.body;
    if (!chat_id || !token) return res.status(400).json({ error: 'Необходимы chat_id и token' });

    db.prepare('INSERT INTO checkins (chat_id, token, timestamp) VALUES (?, ?, ?)')
        .run(String(chat_id), String(token), new Date().toISOString());
    res.json({ success: true });
});

app.get('/api/checkins/:chatId', requireAuth, (req, res) => {
    const chatId = String(req.params.chatId);
    res.json(db.prepare('SELECT * FROM checkins WHERE chat_id = ? ORDER BY timestamp DESC').all(chatId));
});

// ===== API: TELEGRAM БОТ И ИНТЕГРАЦИЯ =====
app.get('/api/telegram-messages', requireAuth, requireAdmin, (req, res) => {
    res.json(db.prepare('SELECT * FROM telegram_messages ORDER BY date DESC').all());
});

app.post('/api/telegram-messages/incoming', (req, res) => {
    const botKey = req.headers['x-bot-key'];
    if (!botKey || botKey !== (process.env.BOT_TOKEN || '').slice(0, 20)) {
        return res.status(403).json({ error: 'Доступ запрещен (Неверный ключ бота)' });
    }
    const { chat_id, username, first_name, last_name, message } = req.body;
    if (!chat_id || !message) return res.status(400).json({ error: 'Обязательные поля: chat_id, message' });

    db.prepare(`
        INSERT INTO telegram_messages (chat_id, username, first_name, last_name, message, date)
        VALUES (?, ?, ?, ?, ?, ?)
    `).run(String(chat_id), username || '', first_name || '', last_name || '', message, new Date().toISOString());
    res.json({ ok: true });
});

app.get('/api/telegram-messages/pending-replies', (req, res) => {
    const botKey = req.headers['x-bot-key'];
    if (!botKey || botKey !== (process.env.BOT_TOKEN || '').slice(0, 20)) {
        return res.status(403).json({ error: 'Доступ запрещен' });
    }
    const pending = db.prepare('SELECT * FROM telegram_messages WHERE reply IS NOT NULL AND reply_sent = 0').all();
    res.json(pending);
});

app.post('/api/telegram-messages/:id/reply', requireAuth, requireAdmin, (req, res) => {
    const { reply } = req.body;
    if (!reply || !reply.trim()) return res.status(400).json({ error: 'Введите текст ответа' });
    const msg = db.prepare('SELECT * FROM telegram_messages WHERE id = ?').get(req.params.id);
    if (!msg) return res.status(404).json({ error: 'Сообщение не найдено' });

    db.prepare('UPDATE telegram_messages SET reply = ?, reply_date = ?, read = 1 WHERE id = ?')
        .run(reply.trim(), new Date().toISOString(), req.params.id);

    logAudit(req.user.id, 'admin', 'REPLY_TELEGRAM', { telegramMsgId: req.params.id }, req);
    res.json({ ok: true });
});

app.put('/api/telegram-messages/:id/read', requireAuth, requireAdmin, (req, res) => {
    db.prepare('UPDATE telegram_messages SET read = 1 WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
});

app.delete('/api/telegram-messages/:id', requireAuth, requireAdmin, (req, res) => {
    db.prepare('DELETE FROM telegram_messages WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
});

app.put('/api/telegram-messages/:id/reply-sent', (req, res) => {
    const botKey = req.headers['x-bot-key'];
    if (!botKey || botKey !== (process.env.BOT_TOKEN || '').slice(0, 20)) {
        return res.status(403).json({ error: 'Доступ запрещен' });
    }
    db.prepare('UPDATE telegram_messages SET reply_sent = 1 WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
});

// ===== API: РАСПИСАНИЕ ЗАНЯТИЙ КЛУБА =====
app.get('/api/schedule', (req, res) => {
    const items = db.prepare(`
        SELECT schedule.*, trainers.name as trainer_name
        FROM schedule
                 LEFT JOIN trainers ON schedule.trainer_id = trainers.id
        ORDER BY day_of_week ASC, start_time ASC
    `).all();
    res.json(items);
});

app.post('/api/schedule', requireAdmin, (req, res) => {
    const { title, trainer_id, room, start_time, end_time, day_of_week, max_capacity } = req.body;
    if (!title || !start_time || !end_time || day_of_week === undefined) {
        return res.status(400).json({ error: 'Заполните основные поля расписания' });
    }

    const result = db.prepare(`
        INSERT INTO schedule (title, trainer_id, room, start_time, end_time, day_of_week, max_capacity)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
        String(title).trim(),
        trainer_id ? Number(trainer_id) : null,
        String(room || '').trim(),
        String(start_time),
        String(end_time),
        Number(day_of_week),
        Number(max_capacity || 20)
    );

    logAudit(req.user.id, 'admin', 'CREATE_SCHEDULE_ITEM', { title }, req);
    res.json({ success: true, itemId: result.lastInsertRowid });
});

app.delete('/api/schedule/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const result = db.prepare('DELETE FROM schedule WHERE id = ?').run(id);
    if (result.changes === 0) return res.status(404).json({ error: 'Занятие не найдено' });
    res.json({ success: true });
});

// ===== ОБРАБОТКА ОШИБОК И 404 =====
app.use((req, res, next) => {
    res.status(404).json({ error: 'Запрашиваемый ресурс не найден' });
});

app.use((err, req, res, next) => {
    console.error('[UNHANDLED ERROR]', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});

// ===== ЗАПУСК СЕРВЕРА =====
const server = app.listen(PORT, () => {
    console.log(`\n==================================================`);
    console.log(`✅ Platinum Fitness Сервер запущен на порту ${PORT}`);
    console.log(`🌐 Адрес локально: http://localhost:${PORT}`);
    console.log(`📁 Папка статики:  ${ROOT_DIR}`);
    console.log(`📊 Авторизация:    HttpOnly Cookie + JWT (Bcrypt)`);
    console.log(`💾 Режим работы:   ${NODE_ENV}`);
    console.log(`==================================================\n`);
});

server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        console.error(`\n❌ Ошибка: Порт ${PORT} уже занят другом процессом!`);
        console.error(`Решение: запустите "taskkill /IM node.exe /F" для завершения старых процессов.\n`);
    } else {
        console.error('Ошибка при старте сервера:', err);
    }
    process.exit(1);
});