const TelegramBot = require('node-telegram-bot-api');
const http = require('http');

const token = process.env.BOT_TOKEN;
if (!token) {
  console.error('[bot] BOT_TOKEN не задан в .env');
  process.exit(1);
}

const API_BASE = 'http://localhost:3000';
const BOT_KEY = token.slice(0, 20); // ключ для авторизации бот-запросов к API

const bot = new TelegramBot(token, { polling: true });

const welcome = `Добро пожаловать в поддержку Platinum Fitness! 💪

Напишите ваш вопрос — и наш менеджер ответит вам как можно скорее.`;

const mainMenuKeyboard = {
  reply_markup: {
    keyboard: [
      ['Абонементы', 'Расписание'],
      ['Контакты', 'Оставить вопрос'],
    ],
    resize_keyboard: true,
  }
};

function sendMainMenu(chatId, text) {
  bot.sendMessage(chatId, text || welcome, mainMenuKeyboard);
}

function sendSubscriptions(chatId) {
  const text = `Абонементы Platinum:

• Базовый — 2 500 сом/мес (зал, раздевалки, душ)
• Стандарт — 4 500 сом/мес (зал, групповые занятия)
• Премиум — 7 000 сом/мес (зал, групповые, SPA/сауна)

Напишите нам, чтобы забронировать подходящий тариф.`;
  bot.sendMessage(chatId, text, { ...mainMenuKeyboard });
}

function sendSchedule(chatId) {
  const text = `Расписание работы клуба:

Пн–Сб: 08:00 — 22:00
Вс: выходной

За подробным расписанием групповых занятий напишите менеджеру.`;
  bot.sendMessage(chatId, text, { ...mainMenuKeyboard });
}

function sendContacts(chatId) {
  const text = `Как нас найти:

Адрес: г. Каракол, ул. Токтогула, 205
Телефон: +996 (XXX) XXX-XX-XX

Также можете написать здесь — менеджер ответит.`;
  bot.sendMessage(chatId, text, { ...mainMenuKeyboard });
}

// /start
bot.onText(/^\/start/i, (msg) => {
  sendMainMenu(msg.chat.id, `Привет, ${msg.from.first_name || 'друг'}!\n\n${welcome}`);
});

bot.onText(/^\/help/i, (msg) => {
  const text = `Я могу:
- показать абонементы;
- подсказать расписание и контакты;
- передать ваш вопрос менеджеру.

Выберите кнопку ниже или напишите вопрос.`;
  sendMainMenu(msg.chat.id, text);
});

bot.onText(/^\/kon/i, (msg) => {
  bot.sendMessage(msg.chat.id, 'Диалог завершён. Если появятся вопросы — напишите снова!', {
    reply_markup: { remove_keyboard: true }
  });
});

// Демонстрационная команда для сканирования/чек-ина
bot.onText(/^\/scan/i, (msg) => {
  bot.sendMessage(msg.chat.id, 'Отправьте фото или код с ресепшена — мы отметим ваш визит.', mainMenuKeyboard);
});

// Все сообщения от клиентов → сохраняем в БД через API
bot.on('message', (msg) => {
  if (!msg.text) return;
  const text = msg.text.trim();
  if (/^\/(start|help|kon|scan)/i.test(text)) return;

  const lower = text.toLowerCase();

  if (lower === 'абонементы') {
    sendSubscriptions(msg.chat.id);
    return;
  }
  if (lower === 'расписание') {
    sendSchedule(msg.chat.id);
    return;
  }
  if (lower === 'контакты') {
    sendContacts(msg.chat.id);
    return;
  }
  if (lower === 'оставить вопрос') {
    bot.sendMessage(msg.chat.id, 'Напишите ваш вопрос текстом — мы передадим его менеджеру.', mainMenuKeyboard);
    return;
  }

  const chatId = String(msg.chat.id);

  // Сохраняем сообщение в БД через сервер
  const data = JSON.stringify({
    chat_id: chatId,
    username: msg.from.username || '',
    first_name: msg.from.first_name || '',
    last_name: msg.from.last_name || '',
    message: text
  });

  const req = http.request(`${API_BASE}/api/telegram-messages/incoming`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-bot-key': BOT_KEY },
  }, (res) => {
    let body = '';
    res.on('data', d => body += d);
    res.on('end', () => {
      if (res.statusCode === 200) {
        bot.sendMessage(chatId, '✅ Ваш вопрос отправлен! Менеджер ответит вам в ближайшее время.');
      } else {
        console.error('[bot] Ошибка сохранения:', res.statusCode, body);
        bot.sendMessage(chatId, '⚠️ Не удалось отправить сообщение. Попробуйте позже.');
      }
    });
  });
  req.on('error', (err) => {
    console.error('[bot] Ошибка соединения с сервером:', err.message);
    bot.sendMessage(chatId, '⚠️ Сервер временно недоступен. Попробуйте позже.');
  });
  req.write(data);
  req.end();
});

// Проверяем каждые 5 секунд — есть ли ответы от админа для отправки клиентам
setInterval(() => {
  const req = http.request(`${API_BASE}/api/telegram-messages/pending-replies`, {
    method: 'GET',
    headers: { 'x-bot-key': BOT_KEY },
  }, (res) => {
    let body = '';
    res.on('data', d => body += d);
    res.on('end', () => {
      if (res.statusCode !== 200) return;
      try {
        const pending = JSON.parse(body);
        pending.forEach((msg) => {
          bot.sendMessage(msg.chat_id, `💬 Ответ от поддержки Platinum:\n\n${msg.reply}`)
            .then(() => {
              // Отмечаем ответ как отправленный
              const markReq = http.request(`${API_BASE}/api/telegram-messages/${msg.id}/reply-sent`, {
                method: 'PUT',
                headers: { 'x-bot-key': BOT_KEY },
              });
              markReq.on('error', () => {});
              markReq.end();
            })
            .catch(err => console.error('[bot] Ошибка отправки ответа:', err.message));
        });
      } catch (e) {}
    });
  });
  req.on('error', () => {});
  req.end();
}, 5000);

bot.on('polling_error', (err) => {
  console.error('[bot] Ошибка polling:', err?.message || err);
});

console.log('[bot] Telegram-бот поддержки Platinum запущен.');
