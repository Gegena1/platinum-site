// ===== СТРАНИЦА ВХОДА =====

// Закрытие бургер-меню при клике по ссылке или вне навигации
(function() {
    const menuToggle = document.getElementById('menu-toggle-login');
    const nav = document.querySelector('.navbar');
    const links = document.querySelectorAll('.nav-auth-links a');

    if (menuToggle) {
        // Закрыть при переходе по пункту меню
        links.forEach(link => link.addEventListener('click', () => {
            menuToggle.checked = false;
        }));

        // Закрыть при клике вне навигации
        document.addEventListener('click', (e) => {
            if (!menuToggle.checked) return;
            if (nav && !nav.contains(e.target)) {
                menuToggle.checked = false;
            }
        });
    }
})();

// Если уже авторизован — переход в кабинет
(function() {
    try {
        const s = sessionStorage.getItem('currentUser');
        if (s && JSON.parse(s).email) {
            window.location.href = 'Кабинет.html';
            return;
        }
    } catch(e) {}
})();

const loginError = document.getElementById('loginError');
const loginForm = document.getElementById('loginForm');
const SESSION_KEY = 'currentUser';

function setError(el, msg) {
    if (!el) return;
    el.textContent = msg || '';
}

function setSession(user) {
     sessionStorage.setItem(SESSION_KEY, JSON.stringify({
         id: user.id,
         name: `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim(),
         email: user.email,
         role: user.role
     }));
}

// Показать/скрыть пароль
function togglePassword(fieldId) {
    const field = document.getElementById(fieldId);
    const icon = field.parentElement.querySelector('.toggle-password i');
    if (field.type === 'password') {
        field.type = 'text';
        icon.classList.replace('fa-eye', 'fa-eye-slash');
    } else {
        field.type = 'password';
        icon.classList.replace('fa-eye-slash', 'fa-eye');
    }
}

// Отправка формы входа
if (loginForm) {
    loginForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        setError(loginError, '');

        const email = document.getElementById('loginEmail').value.trim().toLowerCase();
        const password = document.getElementById('loginPassword').value;

        if (!email || !password) {
            setError(loginError, 'Укажите email и пароль');
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            setError(loginError, 'Некорректный email');
            return;
        }

        try {
            const resp = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });
            const data = await resp.json();

            if (!resp.ok) {
                setError(loginError, data.error || 'Ошибка входа');
                return;
            }

            // Если это тренер — перенаправить в кабинет тренера
            if (data.isTrainer && data.trainer) {
                sessionStorage.setItem('trainerSession', JSON.stringify(data.trainer));
                window.location.href = 'Тренер.html';
                return;
            }

            setSession(data.user);
            window.location.href = 'Кабинет.html';
        } catch (err) {
            setError(loginError, 'Ошибка соединения с сервером');
        }
    });
}

