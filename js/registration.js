// ===== СТРАНИЦА РЕГИСТРАЦИИ =====

// Закрытие бургер-меню при клике по ссылке или вне навигации
(function() {
    const menuToggle = document.getElementById('menu-toggle-register');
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

const registerError = document.getElementById('registerError');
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

// Индикатор силы пароля
document.getElementById('password').addEventListener('input', function () {
    const val = this.value;
    const fill = document.getElementById('strengthFill');
    const text = document.getElementById('strengthText');
    let strength = 0;

    if (val.length >= 8) strength++;
    if (val.length >= 12) strength++;
    if (/[A-Z]/.test(val)) strength++;
    if (/[0-9]/.test(val)) strength++;
    if (/[^A-Za-z0-9]/.test(val)) strength++;

    const levels = [
        { width: '0%', color: '#555', label: '' },
        { width: '20%', color: '#e74c3c', label: 'Очень слабый' },
        { width: '40%', color: '#e67e22', label: 'Слабый' },
        { width: '60%', color: '#f1c40f', label: 'Средний' },
        { width: '80%', color: '#2ecc71', label: 'Хороший' },
        { width: '100%', color: '#d4af37', label: 'Отличный' }
    ];

    const level = levels[strength];
    fill.style.width = level.width;
    fill.style.background = level.color;
    text.textContent = level.label;
    text.style.color = level.color;
});

// Проверка совпадения паролей
document.getElementById('confirmPassword').addEventListener('input', function () {
    const password = document.getElementById('password').value;
    const error = document.getElementById('matchError');
    if (this.value && this.value !== password) {
        error.textContent = 'Пароли не совпадают';
        error.style.color = '#e74c3c';
    } else if (this.value && this.value === password) {
        error.textContent = 'Пароли совпадают ✓';
        error.style.color = '#2ecc71';
    } else {
        error.textContent = '';
    }
});

// Маска телефона
document.getElementById('phone').addEventListener('input', function () {
    let digits = this.value.replace(/\D/g, '');
    if (digits.startsWith('996')) {
        digits = digits.slice(3);
    } else if (digits.startsWith('0')) {
        digits = digits.slice(1);
    }
    digits = digits.slice(0, 9); // оставляем максимум 9 цифр после кода

    let formatted = '+996';
    if (digits.length > 0) formatted += ' (' + digits.slice(0, 3);
    if (digits.length > 3) formatted += ') ' + digits.slice(3, 6);
    if (digits.length > 6) formatted += '-' + digits.slice(6, 8);
    if (digits.length > 8) formatted += '-' + digits.slice(8, 10);
    this.value = formatted;
});

// Отправка формы регистрации
document.getElementById('registerForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    setError(registerError, '');

    const password = document.getElementById('password').value;
    const confirm = document.getElementById('confirmPassword').value;
    if (password !== confirm) {
        document.getElementById('matchError').textContent = 'Пароли не совпадают!';
        document.getElementById('matchError').style.color = '#e74c3c';
        return;
    }

    const payload = {
        firstName: document.getElementById('firstName').value.trim(),
        lastName: document.getElementById('lastName').value.trim(),
        email: document.getElementById('email').value.trim().toLowerCase(),
        phone: document.getElementById('phone').value.trim(),
        birthdate: document.getElementById('birthdate').value,
        password
    };

    if (!payload.firstName || !payload.lastName || !payload.email || !payload.phone || !payload.birthdate || !payload.password) {
        setError(registerError, 'Заполните все поля');
        return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) {
        setError(registerError, 'Некорректный email');
        return;
    }
    if (payload.password.length < 8) {
        setError(registerError, 'Пароль должен быть не менее 8 символов');
        return;
    }

    try {
        const resp = await fetch('/api/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await resp.json();

        if (!resp.ok) {
            setError(registerError, data.error || 'Ошибка регистрации');
            return;
        }

        setSession(data.user);
        document.getElementById('successModal').classList.add('active');
        setTimeout(() => { window.location.href = 'Кабинет.html'; }, 2000);
    } catch (err) {
        setError(registerError, 'Ошибка соединения с сервером');
    }
 });

// Закрыть модальное окно по клику на оверлей
document.getElementById('successModal').addEventListener('click', function (e) {
    if (e.target === this) {
        this.classList.remove('active');
        window.location.href = 'Кабинет.html';
    }
});


