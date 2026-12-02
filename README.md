<div align="center">

<img src="Image/logo.png" alt="Platinum Fitness" width="200" />

# Platinum Fitness

### Платформа для фитнес-клуба: сайт, личные кабинеты и Telegram-бот

Полноценная информационная система клуба **Platinum** — от публичного сайта до админ-панели, онлайн-оплаты абонементов и поддержки клиентов в Telegram.

<br />

[![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![SQLite](https://img.shields.io/badge/SQLite-3-003B57?logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Telegram](https://img.shields.io/badge/Telegram-Bot-26A5E4?logo=telegram&logoColor=white)](https://core.telegram.org/bots)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-F7DF1E?logo=javascript&logoColor=black)](https://developer.mozilla.org/docs/Web/JavaScript)
[![License](https://img.shields.io/badge/License-MIT-3DA639.svg)](LICENSE)

<br />

<a href="#about">О проекте</a> ·
<a href="#features">Возможности</a> ·
<a href="#stack">Технологии</a> ·
<a href="#structure">Структура</a> ·
<a href="#quickstart">Быстрый старт</a> ·
<a href="#api">API</a> ·
<a href="#security">Безопасность</a>

</div>

---

<a id="about"></a>

## 🏋️ О проекте

> **Platinum Fitness** — учебно-практический проект информационной системы фитнес-клуба в городе Каракол. Объединяет публичный сайт, ролевые кабинеты и интеграции в одном решении.

Проект закрывает полный цикл работы клуба с клиентом:

| Направление | Что делает |
|-------------|-----------|
| 🌐 **Публичный сайт** | Презентация клуба, услуги, тренеры, расписание, тарифы, форма связи |
| 👤 **Личные кабинеты** | Отдельные интерфейсы для клиента, тренера и администратора |
| 💳 **Оплата** | Выбор и оплата абонемента, история платежей, статус подписки |
| 🤖 **Интеграции** | Telegram-бот поддержки и публичный доступ через Cloudflare Tunnel |

Система построена на **Node.js + Express** и **SQLite**, клиент — чистый **HTML/CSS/JavaScript** без тяжёлых фреймворков.

---

<a id="features"></a>

## ✨ Возможности

### 👤 Для клиентов

- Регистрация и вход с защищённой аутентификацией (JWT в `httpOnly`-cookie)
- Личный кабинет с редактированием профиля
- Выбор тарифа: **Базовый / Стандарт / Премиум**
- Оплата абонемента с автоматическим расчётом периода подписки
- Сохранение карт (хранятся только маска и срок действия)
- История платежей и текущий статус подписки
- Обращения в поддержку и просмотр ответов администратора
- Отметки о посещении (check-in) через Telegram

### 🧑‍🏫 Для тренеров

- Отдельный вход и персональный кабинет
- Список подопечных с планом и прогрессом
- Создание, редактирование и удаление тренировочных планов
- Учёт количества тренировок и статуса подопечных

### 🛡️ Для администраторов

- Дашборд: пользователи, активные подписки, выручка, тренеры, непрочитанные сообщения
- Управление пользователями: редактирование, блокировка, смена тарифа, удаление
- Управление тренерами и администраторами
- Обработка обращений с сайта: прочитано, ответ, удаление
- Ответы на сообщения из Telegram прямо из панели
- Управление расписанием групповых занятий
- Журнал аудита действий (audit log)

### 🤖 Telegram-бот

- Меню с разделами: абонементы, расписание, контакты, вопрос менеджеру
- Пересылка сообщений клиентов в админ-панель и обратно
- Автоматическая выдача ссылки на сайт при запуске через туннель

---

<a id="stack"></a>

## 🧰 Технологии

| Слой | Стек |
|------|------|
| **Backend** | Node.js, Express 5, `better-sqlite3`, `jsonwebtoken`, `bcryptjs`, `cookie-parser` |
| **Безопасность** | JWT-сессии, bcrypt (12 раундов), Helmet, `express-rate-limit`, RBAC |
| **База данных** | SQLite (WAL-режим, внешние ключи, идемпотентные миграции) |
| **Frontend** | HTML5, CSS3, Vanilla JavaScript, Font Awesome, Google Fonts |
| **Интеграции** | Telegram Bot API, Cloudflare Tunnel |
| **Инфраструктура** | `dotenv`, `qrcode-terminal`, `puppeteer`, `docx` |

---

<a id="structure"></a>

## 📁 Структура проекта

```text
саит platium/
├── Страници/                 # HTML-страницы
│   ├── Гланвая.html          # Лендинг (главная)
│   ├── Вход.html             # Авторизация
│   ├── Регистрация.html      # Регистрация клиента
│   ├── Кабинет.html          # Личный кабинет клиента
│   ├── Тренер.html           # Кабинет тренера
│   └── admin.html            # Панель администратора
├── Стил/
│   └── style.css             # Общие стили сайта
├── js/
│   ├── glavnaya.js           # Логика главной страницы
│   ├── login.js              # Авторизация
│   ├── registration.js       # Регистрация
│   ├── cabinet.js            # Личный кабинет клиента
│   └── trainer.js            # Кабинет тренера
├── server/
│   ├── server.js             # Express-сервер и REST API
│   ├── db.js                 # Подключение к SQLite и миграции
│   ├── migrate-to-sqlite.js  # Скрипт миграции данных
│   ├── generate-tunnel-qr.js # Генерация QR-кода для туннеля
│   └── config.yml            # Конфигурация
├── Телеграмм_бот/
│   └── Platinum_bot.js       # Telegram-бот поддержки
├── База данных/              # Файлы SQLite (platinum.db)
├── Image/                    # Логотипы, иконки, изображения
├── dokumtntacia/             # Проектная документация
├── launcher.js               # Запуск сервера + туннеля + бота
├── init-env.bat              # Мастер настройки .env
├── start-server.bat          # Запуск на Windows
├── stop-server.bat           # Остановка на Windows
├── .env.example              # Шаблон переменных окружения
└── package.json
```

---

<a id="quickstart"></a>

## 🚀 Быстрый старт

**Требования:** Node.js 18+, npm 9+, Windows / Linux / macOS.

**1. Клонирование**

```bash
git clone https://github.com/ВАШ_ЛОГИН/platinum-fitness.git
cd platinum-fitness
```

**2. Зависимости**

```bash
npm install
cd server && npm install && cd ..
```

**3. Окружение** — на Windows запустите `init-env.bat`, вручную — скопируйте шаблон:

```bash
cp .env.example .env
```

Сгенерируйте секрет и впишите его в `.env`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**4. Запуск**

```bash
npm start
```

Или двойным кликом по `start-server.bat`. Сайт откроется на **http://localhost:3000**.

<details>
<summary><b>Запуск вместе с туннелем и ботом</b></summary>

```bash
node launcher.js
```

Лаунчер поднимет сервер, Cloudflare Tunnel, выведет публичный URL и QR-код, затем стартует Telegram-бота.
</details>

---

<a id="env"></a>

## ⚙️ Переменные окружения

| Переменная | Обязательна | Описание |
|-----------|:-----------:|----------|
| `JWT_SECRET` | ✅ | Секрет для подписи JWT, минимум 32 символа |
| `ADMIN_EMAIL` | ✅ | E-mail главного администратора |
| `ADMIN_PASSWORD` | ✅ | Пароль главного администратора |
| `SESSION_TTL` | — | Время жизни сессии (по умолчанию `7d`) |
| `COOKIE_SECURE` | — | `true` в production за HTTPS |
| `BOT_TOKEN` | — | Токен Telegram-бота |
| `SUPPORT_CHAT_ID` | — | ID чата поддержки |
| `NODE_ENV` | — | `development` или `production` |

> 🔒 Файл `.env` содержит секреты и уже исключён из Git через `.gitignore`.

---

<a id="scripts"></a>

## 🧩 Скрипты

| Команда | Описание |
|---------|----------|
| `npm start` | Запуск сервера |
| `node launcher.js` | Сервер + туннель + бот |
| `init-env.bat` | Создание `.env` и генерация `JWT_SECRET` |
| `start-server.bat` | Запуск на Windows |
| `stop-server.bat` | Остановка всех процессов |

---

<a id="api"></a>

## 🔌 API

Базовый префикс — `/api`. Защищённые маршруты используют сессионную cookie.

<details>
<summary><b>🔑 Аутентификация</b></summary>

| Метод | Маршрут | Доступ | Описание |
|-------|---------|--------|----------|
| `POST` | `/api/register` | Все | Регистрация клиента |
| `POST` | `/api/login` | Все | Единый вход (клиент / тренер / админ) |
| `POST` | `/api/logout` | Авторизованные | Выход |
| `GET` | `/api/me` | Авторизованные | Текущая сессия |

</details>

<details>
<summary><b>👤 Пользователи и профиль</b></summary>

| Метод | Маршрут | Доступ | Описание |
|-------|---------|--------|----------|
| `GET` | `/api/user/:id` | Владелец / Админ | Данные профиля |
| `PUT` | `/api/user/:id` | Владелец / Админ | Обновление профиля |
| `POST` | `/api/user/:id/password` | Владелец / Админ | Смена пароля |
| `DELETE` | `/api/user/:id` | Владелец / Админ | Удаление аккаунта |
| `GET` | `/api/users` | Админ | Список пользователей |

</details>

<details>
<summary><b>🧑‍🏫 Тренеры и подопечные</b></summary>

| Метод | Маршрут | Доступ | Описание |
|-------|---------|--------|----------|
| `GET` | `/api/trainers` | Все | Публичный список тренеров |
| `GET/POST/PUT/DELETE` | `/api/admin/trainers` | Админ | Управление тренерами |
| `GET` | `/api/trainer/:id` | Тренер / Админ | Профиль и подопечные |
| `POST/PUT/DELETE` | `/api/trainer/:id/trainee` | Тренер / Админ | Управление подопечными |
| `GET/POST/PUT/DELETE` | `/api/trainer/:id/plan` | Тренер / Админ | Тренировочные планы |

</details>

<details>
<summary><b>💳 Платежи и карты</b></summary>

| Метод | Маршрут | Доступ | Описание |
|-------|---------|--------|----------|
| `POST` | `/api/payments` | Авторизованные | Оплата абонемента |
| `GET` | `/api/payments` | Авторизованные | История платежей |
| `GET/POST/DELETE` | `/api/cards` | Авторизованные | Управление картами |

</details>

<details>
<summary><b>💬 Сообщения и поддержка</b></summary>

| Метод | Маршрут | Доступ | Описание |
|-------|---------|--------|----------|
| `POST` | `/api/messages` | Клиент | Отправить обращение |
| `GET` | `/api/messages/my` | Клиент | Свои обращения |
| `GET/PUT/DELETE` | `/api/messages` | Админ | Обработка обращений |
| `POST` | `/api/messages/:id/reply` | Админ | Ответ на обращение |

</details>

<details>
<summary><b>🤖 Telegram, расписание, статистика</b></summary>

| Метод | Маршрут | Доступ | Описание |
|-------|---------|--------|----------|
| `GET` | `/api/telegram-messages` | Админ | Сообщения из Telegram |
| `POST` | `/api/telegram-messages/:id/reply` | Админ | Ответ в Telegram |
| `GET` | `/api/schedule` | Все | Расписание занятий |
| `POST/DELETE` | `/api/schedule` | Админ | Управление расписанием |
| `GET` | `/api/admin/stats` | Админ | Статистика дашборда |
| `GET` | `/api/admin/logs` | Админ | Журнал аудита |

</details>

---

<a id="security"></a>

## 🔐 Безопасность

| Механизм | Реализация |
|----------|-----------|
| **Пароли** | `bcrypt` (12 раундов) + прозрачная миграция со старого SHA-256 |
| **Сессии** | JWT в `httpOnly` cookie, `SameSite=Lax`, `Secure` в production |
| **Доступ** | Ролевая модель `user` / `trainer` / `admin` с middleware проверки |
| **Защита от перебора** | Rate limiting для входа, регистрации и API |
| **HTTP-заголовки** | Helmet |
| **Валидация** | Проверка и ограничение длины всех входящих данных |
| **Аудит** | Журнал ключевых действий с IP-адресом |
| **Секреты** | Вынесены в `.env` и исключены из репозитория |

---

<a id="roadmap"></a>

## 🗺️ Roadmap

| Статус | Задача |
|:------:|--------|
| ![planned](https://img.shields.io/badge/-planned-lightgrey) | REST-фронтенд без перезагрузок страниц |
| ![planned](https://img.shields.io/badge/-planned-lightgrey) | Реальный платёжный шлюз |
| ![planned](https://img.shields.io/badge/-planned-lightgrey) | Уведомления об окончании подписки |
| ![planned](https://img.shields.io/badge/-planned-lightgrey) | Мобильное приложение / PWA |
| ![planned](https://img.shields.io/badge/-planned-lightgrey) | Экспорт отчётов в Excel / PDF |
| ![planned](https://img.shields.io/badge/-planned-lightgrey) | Покрытие API тестами |

---

<a id="license"></a>

## 📄 Лицензия

Проект распространяется под лицензией **MIT**. Подробнее — в файле [LICENSE](LICENSE).

---

<a id="contacts"></a>

## 📬 Контакты

| | |
|--|--|
| 📍 Адрес | г. Каракол, ул. Токтогула, 205 |
| 🕘 Режим | Пн–Сб: 08:00 — 22:00, Вс — выходной |
| 💬 Telegram | через бота поддержки |

---

<div align="center">

**Platinum Fitness** — сильнее с каждым днём.

Сделано с заботой о здоровье и удобстве клиентов.

</div>
