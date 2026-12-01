// ===== ГЛАВНАЯ СТРАНИЦА =====

// Закрытие бургер-меню при клике по ссылке или вне навигации
(function() {
    const menuToggle = document.getElementById('menu-toggle');
    const nav = document.querySelector('.navbar');
    const links = document.querySelectorAll('.nav-links a');

    // Закрыть при переходе по пункту меню
    links.forEach(link => link.addEventListener('click', () => {
        if (menuToggle) menuToggle.checked = false;
    }));

    // Закрыть при клике вне навигации
    document.addEventListener('click', (e) => {
        if (!menuToggle || !menuToggle.checked) return;
        if (nav && !nav.contains(e.target)) {
            menuToggle.checked = false;
        }
    });
})();

// Защита от XSS при подстановке пользовательских данных в innerHTML
function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Проверка авторизации и замена кнопки навигации
(function() {
    const SESSION_KEY = 'currentUser';
    let session = null;
    try {
        const raw = sessionStorage.getItem(SESSION_KEY);
        if (raw) session = JSON.parse(raw);
    } catch(e) {}

    // Проверка тренерской сессии
    let trainerSession = null;
    try {
        const raw = sessionStorage.getItem('trainerSession');
        if (raw) trainerSession = JSON.parse(raw);
    } catch(e) {}

    const navItem = document.getElementById('navAuthItem');
    const loginItem = document.getElementById('navLoginItem');

    if (trainerSession && trainerSession.name) {
        if (loginItem) loginItem.style.display = 'none';
        const firstName = String(trainerSession.name).split(' ')[0];
        navItem.innerHTML = `
            <a href="Тренер.html" class="btn-nav" style="white-space:nowrap;display:inline-flex;align-items:center;gap:6px;">
                <i class="fa-img fa-img-user-tie"></i> ${escapeHtml(firstName)}
            </a>
        `;
    } else if (session && session.name) {
        // Скрыть кнопку Вход
        if (loginItem) loginItem.style.display = 'none';
        const firstName = String(session.name).split(' ')[0];
        // Заменить Регистрация на имя пользователя
        navItem.innerHTML = `
            <a href="Кабинет.html" class="btn-nav" style="white-space:nowrap;display:inline-flex;align-items:center;gap:6px;">
                <i class="fa-img fa-img-user"></i> ${escapeHtml(firstName)}
            </a>
        `;
    }
})();

// Сохранение сообщений из контактной формы
(function() {
    const SESSION_KEY_MSG = 'currentUser';
    const form = document.getElementById('contactForm');
    const msg = document.getElementById('contactMessage');

    function getMsgSession() {
        try { const r = sessionStorage.getItem(SESSION_KEY_MSG); return r ? JSON.parse(r) : null; }
        catch (e) { return null; }
    }

    // Предзаполнение полей если пользователь авторизован
    const s = getMsgSession();
    if (s) {
        if (s.name) form.querySelector('[name="name"]').value = s.name;
        if (s.email) form.querySelector('[name="email"]').value = s.email;
    }

    form.addEventListener('submit', async function(e) {
        e.preventDefault();

        const session = getMsgSession();
        if (!session || !session.id) {
            msg.innerHTML = 'Чтобы отправить сообщение, <a href="Вход.html" style="color:#3498db;text-decoration:underline">войдите</a> или <a href="Регистрация.html" style="color:#3498db;text-decoration:underline">зарегистрируйтесь</a>.';
            msg.style.color = '#e74c3c';
            return;
        }

        const name = this.querySelector('[name="name"]').value.trim();
        const phone = this.querySelector('[name="phone"]').value.trim();
        const email = this.querySelector('[name="email"]').value.trim();
        const message = this.querySelector('[name="message"]').value.trim();

        if (!phone) {
            msg.textContent = 'Укажите телефон';
            msg.style.color = '#e74c3c';
            return;
        }

        try {
            const resp = await fetch('/api/messages', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, phone, email: email || '—', message: message || '—' })
            });

            if (resp.status === 401) {
                sessionStorage.removeItem(SESSION_KEY_MSG);
                msg.innerHTML = 'Сессия истекла. <a href="Вход.html" style="color:#3498db;text-decoration:underline">Войдите снова</a>.';
                msg.style.color = '#e74c3c';
                return;
            }

            if (resp.ok) {
                msg.textContent = '✓ Заявка отправлена! Ответ появится в личном кабинете → «Мои обращения».';
                msg.style.color = '#2ecc71';
                this.reset();
                // Восстановим предзаполнение
                const s2 = getMsgSession();
                if (s2) {
                    if (s2.name) form.querySelector('[name="name"]').value = s2.name;
                    if (s2.email) form.querySelector('[name="email"]').value = s2.email;
                }
                setTimeout(() => { msg.textContent = ''; }, 6000);
            } else {
                const data = await resp.json().catch(() => ({}));
                msg.textContent = data.error || 'Ошибка отправки. Попробуйте позже.';
                msg.style.color = '#e74c3c';
            }
        } catch (err) {
            msg.textContent = 'Ошибка соединения с сервером';
            msg.style.color = '#e74c3c';
        }
    });
})();

// Оплата абонемента — редирект в Кабинет
(function() {
    const SESSION_KEY_PAY = 'currentUser';
    document.querySelectorAll('.pricing-grid .price-card .btn').forEach(function(btn) {
        btn.addEventListener('click', function(e) {
            e.preventDefault();
            let s = null;
            try { const r = sessionStorage.getItem(SESSION_KEY_PAY); if (r) s = JSON.parse(r); } catch(ex) {}
            if (s && s.id) {
                window.location.href = 'Кабинет.html#subscription';
            } else {
                window.location.href = 'Вход.html';
            }
        });
    });
})();

