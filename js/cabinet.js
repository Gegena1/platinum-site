// ===== ЛИЧНЫЙ КАБИНЕТ ПОЛЬЗОВАТЕЛЯ =====

// Закрытие бургер-меню при клике по ссылке или вне навигации
(function() {
    const menuToggle = document.getElementById('menu-toggle-cabinet');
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

const SESSION_KEY = 'currentUser';

// Утилита экранирования HTML — защита от XSS при подстановке
// пользовательских данных в innerHTML / template literals.
function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Проверка авторизации
function getSession() {
    try {
        const raw = sessionStorage.getItem(SESSION_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
}

function setSession(user) {
     sessionStorage.setItem(SESSION_KEY, JSON.stringify({
         id: user.id,
         name: `${user.first_name || user.name || ''} ${user.last_name || ''}`.trim(),
         email: user.email,
         role: user.role
     }));
}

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

function formatDate(str) {
    if (!str) return '—';
    const d = new Date(str);
    if (isNaN(d)) return str;
    return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function formatDateTime(str) {
    if (!str) return '—';
    const d = new Date(str);
    if (isNaN(d)) return str;
    return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })
         + ' ' + d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

// ========== INIT ==========
const session = getSession();
if (!session) {
    window.location.href = 'Вход.html';
}

let currentUser = null;
let currentUserRole = null;

async function initCabinet() {
     try {
         // Получаем актуальные данные пользователя с сервера (включая роль)
         const resp = await fetch('/api/me');
         if (!resp.ok) {
             sessionStorage.removeItem(SESSION_KEY);
             window.location.href = 'Вход.html';
             return;
         }
        const data = await resp.json();
        currentUserRole = data.role;
        
        // Если обычный пользователь или админ — получаем информацию из registrations
        if (data.user) {
            currentUser = data.user;
        } else {
            // Для тренера — данные из trainers
            currentUser = data.trainer;
        }
     } catch (e) {
         console.error('Error loading user:', e);
         sessionStorage.removeItem(SESSION_KEY);
         window.location.href = 'Вход.html';
         return;
     }

    renderProfile();

    // ========== НАВИГАЦИЯ ПО ВКЛАДКАМ ==========
    function switchTab(tabName) {
        document.querySelectorAll('.cabinet-nav-item').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.cabinet-tab').forEach(t => t.classList.remove('active'));
        const navBtn = document.querySelector(`.cabinet-nav-item[data-tab="${tabName}"]`);
        if (navBtn) navBtn.classList.add('active');
        const tab = document.getElementById('tab-' + tabName);
        if (tab) tab.classList.add('active');
    }
    document.querySelectorAll('.cabinet-nav-item').forEach(btn => {
        btn.addEventListener('click', function () {
            switchTab(this.dataset.tab);
        });
    });

    // Автопереход по хэшу (#subscription и т.д.)
    if (window.location.hash) {
        const tab = window.location.hash.slice(1);
        if (document.getElementById('tab-' + tab)) switchTab(tab);
    }

    // ========== ВЫХОД ==========
    document.getElementById('logoutBtn').addEventListener('click', async function (e) {
        e.preventDefault();
        try { await fetch('/api/logout', { method: 'POST' }); } catch (err) {}
        sessionStorage.removeItem(SESSION_KEY);
        window.location.href = 'Гланвая.html';
    });

    // ========== РЕДАКТИРОВАНИЕ ПРОФИЛЯ ==========
    document.getElementById('editForm')?.addEventListener('submit', async function (e) {
         e.preventDefault();
         const msg = document.getElementById('editMessage');

         const payload = {
             first_name: document.getElementById('editFirstName').value.trim(),
             last_name: document.getElementById('editLastName').value.trim(),
             email: document.getElementById('editEmail').value.trim().toLowerCase(),
             phone: document.getElementById('editPhone').value.trim(),
             birthdate: document.getElementById('editBirthdate').value
         };

         try {
             const userId = currentUser.id || session.id;
             const resp = await fetch('/api/user/' + userId, {
                 method: 'PUT',
                 headers: { 'Content-Type': 'application/json' },
                 body: JSON.stringify(payload)
             });
             const data = await resp.json();

             if (!resp.ok) {
                 msg.textContent = data.error || 'Ошибка сохранения';
                 msg.style.color = '#e74c3c';
                 return;
             }

             currentUser = data.user;
             setSession(currentUser);
             renderProfile();

             msg.textContent = '✓ Изменения сохранены';
             msg.style.color = '#2ecc71';
             setTimeout(() => { msg.textContent = ''; }, 3000);
         } catch (err) {
             msg.textContent = 'Ошибка соединения с сервером';
             msg.style.color = '#e74c3c';
         }
     });

    // ========== СМЕНА ПАРОЛЯ ==========
    document.getElementById('passwordForm')?.addEventListener('submit', async function (e) {
         e.preventDefault();
         const msg = document.getElementById('passwordMessage');

         const currentPassword = document.getElementById('currentPassword').value;
         const newPassword = document.getElementById('newPassword').value;
         const confirmPass = document.getElementById('confirmNewPassword').value;

         if (newPassword !== confirmPass) {
             msg.textContent = 'Новые пароли не совпадают';
             msg.style.color = '#e74c3c';
             return;
         }

         if (newPassword.length < 8) {
             msg.textContent = 'Пароль должен быть не менее 8 символов';
             msg.style.color = '#e74c3c';
             return;
         }

         try {
             const userId = currentUser.id || session.id;
             const resp = await fetch('/api/user/' + userId + '/password', {
                 method: 'POST',
                 headers: { 'Content-Type': 'application/json' },
                 body: JSON.stringify({ currentPassword, newPassword })
             });
             const data = await resp.json();

             if (!resp.ok) {
                 msg.textContent = data.error || 'Ошибка смены пароля';
                 msg.style.color = '#e74c3c';
                 return;
             }

             msg.textContent = '✓ Пароль успешно изменён';
             msg.style.color = '#2ecc71';
             this.reset();
             setTimeout(() => { msg.textContent = ''; }, 3000);
         } catch (err) {
             msg.textContent = 'Ошибка соединения с сервером';
             msg.style.color = '#e74c3c';
         }
     });

    // ========== ОПЛАТА АБОНЕМЕНТА ==========
    const PAY_PLAN_NAMES = { basic: 'Базовый', standard: 'Стандарт', premium: 'Премиум' };
    const PAY_PLAN_PRICES = { basic: 2500, standard: 4500, premium: 7000 };
    let selectedPlan = null;

    function formatCardNumber(v) {
        return v.replace(/\D/g, '').replace(/(\d{4})(?=\d)/g, '$1 ').slice(0, 19);
    }
    function luhnCheck(num) {
        const digits = num.replace(/\D/g, '');
        if (digits.length < 13 || digits.length > 19) return false;
        let sum = 0;
        for (let i = digits.length - 1, alt = false; i >= 0; i--, alt = !alt) {
            let n = parseInt(digits[i], 10);
            if (alt) { n *= 2; if (n > 9) n -= 9; }
            sum += n;
        }
        return sum % 10 === 0;
    }
    function validateExpiry(v) {
        if (!/^\d{2}\/\d{2}$/.test(v)) return false;
        const [mm, yy] = v.split('/').map(Number);
        if (mm < 1 || mm > 12) return false;
        const now = new Date();
        const expYear = 2000 + yy;
        const expMonth = mm;
        return (expYear > now.getFullYear()) || (expYear === now.getFullYear() && expMonth >= (now.getMonth() + 1));
    }
    function formatMoney(n) {
        return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' сом';
    }

    // Автоформат номера карты
    document.getElementById('payCardNumber')?.addEventListener('input', function () {
        const pos = this.selectionStart;
        const old = this.value;
        this.value = formatCardNumber(this.value);
        const diff = this.value.length - old.length;
        this.setSelectionRange(pos + diff, pos + diff);
    });
    // Автоформат срока
    document.getElementById('payCardExpiry')?.addEventListener('input', function () {
        let v = this.value.replace(/\D/g, '');
        if (v.length >= 2) v = v.slice(0, 2) + '/' + v.slice(2);
        this.value = v.slice(0, 5);
    });

    // Открыть модалку оплаты
    document.querySelectorAll('.btn-select-plan').forEach(btn => {
        btn.addEventListener('click', function () {
            selectedPlan = this.dataset.plan;
            const name = PAY_PLAN_NAMES[selectedPlan];
            const price = PAY_PLAN_PRICES[selectedPlan];
            document.getElementById('payModalTitle').textContent = 'Оплата абонемента';
            document.getElementById('payPlanLabel').textContent = name;
            document.getElementById('payAmountLabel').textContent = formatMoney(price);
            document.getElementById('paySubmitAmount').textContent = formatMoney(price);
            document.getElementById('paymentFormWrap').style.display = '';
            document.getElementById('paymentReceiptWrap').style.display = 'none';
            document.getElementById('payFormError').style.display = 'none';
            document.getElementById('cardNumberError').style.display = 'none';
            document.getElementById('cardPaymentForm').reset();
            // Скрыть форму ввода карты (покажется только при нажатии "Добавить новую карту")
            document.getElementById('cardPaymentForm').style.display = 'none';
            document.getElementById('paymentModal').classList.add('active');
        });
    });

     // Закрыть модалки
     document.getElementById('closePaymentModal')?.addEventListener('click', () => {
         document.getElementById('paymentModal').classList.remove('active');
     });
     document.getElementById('paymentModal')?.addEventListener('click', function (e) {
         if (e.target === this) this.classList.remove('active');
     });
     document.getElementById('closeReceiptBtn')?.addEventListener('click', () => {
         document.getElementById('paymentModal').classList.remove('active');
         // Очистить и сбросить форму
         document.getElementById('cardPaymentForm').reset();
         document.getElementById('paymentFormWrap').style.display = '';
         document.getElementById('paymentReceiptWrap').style.display = 'none';
         document.getElementById('cardPaymentForm').style.display = 'none';
         // Перезагрузить данные пользователя с сервера, чтобы отобразилось обновленное состояние
         fetch('/api/me').then(r => r.json()).then(data => {
             if (data.user) {
                 currentUser = data.user;
                 renderProfile();
                 renderSubscription();
             }
         }).catch(e => console.log(e));
     });

    // Отправка оплаты
    document.getElementById('cardPaymentForm')?.addEventListener('submit', async function (e) {
        e.preventDefault();
        const errEl = document.getElementById('payFormError');
        const cardNumErr = document.getElementById('cardNumberError');
        errEl.style.display = 'none';
        cardNumErr.style.display = 'none';

        const cardNum = document.getElementById('payCardNumber').value;
        const expiry = document.getElementById('payCardExpiry').value;
        const cvv = document.getElementById('payCardCVV').value;
        const holder = document.getElementById('payCardHolder').value.trim();
        const saveCard = document.getElementById('paySaveCard').checked;

        // Валидация
        if (!luhnCheck(cardNum)) {
            cardNumErr.textContent = 'Неверный номер карты';
            cardNumErr.style.display = 'block';
            return;
        }
        if (!validateExpiry(expiry)) {
            errEl.textContent = 'Неверный срок действия карты';
            errEl.style.display = 'block';
            return;
        }
        if (!/^\d{3,4}$/.test(cvv)) {
            errEl.textContent = 'CVV должен содержать 3 или 4 цифры';
            errEl.style.display = 'block';
            return;
        }
        if (!holder || holder.length < 3) {
            errEl.textContent = 'Укажите имя владельца карты';
            errEl.style.display = 'block';
            return;
        }

        // Показать загрузку
        document.getElementById('paymentProcessingModal').classList.add('active');
        document.getElementById('paySubmitBtn').disabled = true;

        // Имитация задержки обработки
        await new Promise(r => setTimeout(r, 1500));

        try {
            const digits = cardNum.replace(/\D/g, '');
            const [expiryMonth, expiryYear] = expiry.split('/').map(Number);
            const resp = await fetch('/api/payments', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    plan: selectedPlan,
                    cardLast4: digits.slice(-4),
                    cardHolder: holder,
                    expiryMonth: expiryMonth,
                    expiryYear: expiryYear,
                    saveCard: saveCard
                })
            });
            const data = await resp.json();
            document.getElementById('paymentProcessingModal').classList.remove('active');

            if (!resp.ok) {
                errEl.textContent = data.error || 'Ошибка оплаты';
                errEl.style.display = 'block';
                document.getElementById('paySubmitBtn').disabled = false;
                return;
            }

             // Обновляем пользователя (если сервер вернул данные)
             if (data.user) {
                 currentUser = data.user;
                 setSession(currentUser);
             } else {
                 // Иначе загружаем актуальные данные с сервера
                 const userResp = await fetch('/api/me');
                 if (userResp.ok) {
                     const userData = await userResp.json();
                     currentUser = userData.user;
                     setSession(currentUser);
                 }
             }
             
             renderSubscription();
             renderPaymentHistory();
             loadUserCards(); // Перезагрузить список карт

             // Показать чек
             const p = data.payment;
             document.getElementById('receiptDetails').innerHTML = `
                 <div style="display:flex;justify-content:space-between;padding:4px 0"><span style="color:#888">Абонемент:</span><strong>${escapeHtml(PAY_PLAN_NAMES[p.plan])}</strong></div>
                 <div style="display:flex;justify-content:space-between;padding:4px 0"><span style="color:#888">Сумма:</span><strong style="color:#d4af37">${formatMoney(p.amount)}</strong></div>
                 <div style="display:flex;justify-content:space-between;padding:4px 0"><span style="color:#888">Карта:</span><span>•••• ${escapeHtml(p.card_last4)}</span></div>
                 <div style="display:flex;justify-content:space-between;padding:4px 0"><span style="color:#888">Дата:</span><span>${formatDateTime(p.created_at)}</span></div>
                 <div style="display:flex;justify-content:space-between;padding:4px 0"><span style="color:#888">Действует до:</span><strong>${formatDate(p.subscription_end)}</strong></div>
                 <div style="display:flex;justify-content:space-between;padding:4px 0"><span style="color:#888">Статус:</span><span style="color:#2ecc71">✓ Оплачено</span></div>
             `;
             document.getElementById('paymentFormWrap').style.display = 'none';
             document.getElementById('paymentReceiptWrap').style.display = '';
        } catch (err) {
            document.getElementById('paymentProcessingModal').classList.remove('active');
            errEl.textContent = 'Ошибка соединения с сервером';
            errEl.style.display = 'block';
        }
        document.getElementById('paySubmitBtn').disabled = false;
    });

    // ========== СОХРАНЕННЫЕ КАРТЫ ==========
    let savedCards = [];
    let selectedCardForPayment = null;

    async function loadUserCards() {
        try {
            const resp = await fetch('/api/cards');
            if (resp.ok) {
                savedCards = await resp.json();
                renderCardsTable();
            }
        } catch (e) {
            console.error('Error loading cards:', e);
        }
    }

    function renderCardsTable() {
        const tbody = document.getElementById('cardsTableBody');
        if (!tbody) return;

        if (savedCards.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="6" style="text-align: center; padding: 40px; color: #888;">
                        Нет сохранённых карт. <a href="#" onclick="document.getElementById('addCardBtn').click(); return false;" style="color: #d4af37; text-decoration: underline;">Добавить первую карту</a>
                    </td>
                </tr>
            `;
            return;
        }

        tbody.innerHTML = savedCards.map(card => {
            const expiryText = card.expiry_month && card.expiry_year 
                ? `${String(card.expiry_month).padStart(2, '0')}/${String(card.expiry_year).slice(-2)}`
                : '—';
            const defaultBadge = card.is_default 
                ? '<span style="background:#d4af37;color:#000;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:700">По умолчанию</span>' 
                : '';
            return `
                <tr>
                    <td style="font-family:monospace;font-size:15px">•••• ${escapeHtml(card.card_last4)}</td>
                    <td>Visa/Mastercard</td>
                    <td>${escapeHtml(card.card_holder || '—')}</td>
                    <td>${expiryText}</td>
                    <td>${defaultBadge}</td>
                    <td>
                        ${!card.is_default ? `<button onclick="setDefaultCard(${card.id})" style="padding:4px 8px;margin-right:4px;font-size:12px;border:1px solid #444;background:#222;color:#fff;border-radius:4px;cursor:pointer">По умолчанию</button>` : ''}
                        <button onclick="deleteCard(${card.id})" style="padding:4px 8px;font-size:12px;border:1px solid #722;background:#7f1d1d;color:#fff;border-radius:4px;cursor:pointer">Удалить</button>
                    </td>
                </tr>
            `;
        }).join('');
    }

    async function setDefaultCard(cardId) {
        try {
            const resp = await fetch(`/api/cards/${cardId}/default`, { method: 'PUT' });
            if (resp.ok) {
                await loadUserCards();
            } else {
                alert('Ошибка при установке карты по умолчанию');
            }
        } catch (e) {
            alert('Ошибка соединения');
        }
    }

    async function deleteCard(cardId) {
        if (!confirm('Удалить эту карту?')) return;
        try {
            const resp = await fetch(`/api/cards/${cardId}`, { method: 'DELETE' });
            if (resp.ok) {
                await loadUserCards();
            } else {
                alert('Ошибка при удалении карты');
            }
        } catch (e) {
            alert('Ошибка соединения');
        }
    }

    // Отображение сохраненных карт в модалке оплаты
    function displaySavedCardsForPayment() {
        const savedSection = document.getElementById('savedCardsSection');
        const savedList = document.getElementById('savedCardsList');
        const cardForm = document.getElementById('cardPaymentForm');

        if (!savedSection || !savedList) return;

        if (savedCards.length === 0) {
            savedSection.style.display = 'none';
            cardForm.style.display = 'block';
            return;
        }

        savedSection.style.display = 'block';
        cardForm.style.display = 'none';
        selectedCardForPayment = savedCards.find(c => c.is_default) || savedCards[0];

        savedList.innerHTML = savedCards.map(card => {
            const isSelected = selectedCardForPayment && selectedCardForPayment.id === card.id;
            const expiryText = card.expiry_month && card.expiry_year 
                ? `${String(card.expiry_month).padStart(2, '0')}/${String(card.expiry_year).slice(-2)}`
                : '';
            return `
                <div class="saved-card-option ${isSelected ? 'selected' : ''}" 
                     onclick="selectSavedCardForPayment(${card.id})"
                     style="border:2px solid ${isSelected ? '#d4af37' : '#333'};border-radius:10px;padding:14px;cursor:pointer;background:${isSelected ? 'rgba(212,175,55,0.1)' : '#1a1a1a'};transition:all 0.2s">
                    <div style="display:flex;justify-content:space-between;align-items:center">
                        <div style="display:flex;align-items:center;gap:12px">
                            <div style="width:40px;height:26px;background:linear-gradient(135deg,#1a1f71,#0d47a1);border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:10px;color:#fff;font-weight:700">VISA</div>
                            <div>
                                <div style="font-weight:700;font-size:15px">•••• ${escapeHtml(card.card_last4)}</div>
                                <div style="font-size:12px;color:#888">${escapeHtml(card.card_holder || '—')} ${expiryText ? '• ' + expiryText : ''}</div>
                            </div>
                        </div>
                        ${card.is_default ? '<span style="background:#d4af37;color:#000;padding:2px 8px;border-radius:4px;font-size:10px;font-weight:700">По умолчанию</span>' : ''}
                    </div>
                </div>
            `;
        }).join('');
    }

    function selectSavedCardForPayment(cardId) {
        selectedCardForPayment = savedCards.find(c => c.id === cardId);
        displaySavedCardsForPayment();
    }

    // Кнопка "Добавить новую карту" в модалке оплаты
    document.getElementById('addNewCardPayBtn')?.addEventListener('click', function() {
        document.getElementById('savedCardsSection').style.display = 'none';
        document.getElementById('cardPaymentForm').style.display = 'block';
        selectedCardForPayment = null;
    });

    // Обновить кнопку оплаты для работы с сохраненными картами
    document.getElementById('paySubmitBtn')?.addEventListener('click', async function() {
        // Если выбрана сохраненная карта
        if (selectedCardForPayment) {
            const errEl = document.getElementById('payFormError');
            errEl.style.display = 'none';

            document.getElementById('paymentProcessingModal').classList.add('active');
            this.disabled = true;

            await new Promise(r => setTimeout(r, 1500));

            try {
                const resp = await fetch('/api/payments', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        plan: selectedPlan,
                        cardLast4: selectedCardForPayment.card_last4,
                        cardHolder: selectedCardForPayment.card_holder,
                        saveCard: false
                    })
                });
                const data = await resp.json();
                document.getElementById('paymentProcessingModal').classList.remove('active');

                if (!resp.ok) {
                    errEl.textContent = data.error || 'Ошибка оплаты';
                    errEl.style.display = 'block';
                    this.disabled = false;
                    return;
                }

                if (data.user) {
                    currentUser = data.user;
                    setSession(currentUser);
                }

                renderSubscription();
                renderPaymentHistory();
                loadUserCards();

                const p = data.payment;
                document.getElementById('receiptDetails').innerHTML = `
                    <div style="display:flex;justify-content:space-between;padding:4px 0"><span style="color:#888">Абонемент:</span><strong>${escapeHtml(PAY_PLAN_NAMES[p.plan])}</strong></div>
                    <div style="display:flex;justify-content:space-between;padding:4px 0"><span style="color:#888">Сумма:</span><strong style="color:#d4af37">${formatMoney(p.amount)}</strong></div>
                    <div style="display:flex;justify-content:space-between;padding:4px 0"><span style="color:#888">Карта:</span><span>•••• ${escapeHtml(p.card_last4)}</span></div>
                    <div style="display:flex;justify-content:space-between;padding:4px 0"><span style="color:#888">Дата:</span><span>${formatDateTime(p.created_at)}</span></div>
                    <div style="display:flex;justify-content:space-between;padding:4px 0"><span style="color:#888">Действует до:</span><strong>${formatDate(p.subscription_end)}</strong></div>
                    <div style="display:flex;justify-content:space-between;padding:4px 0"><span style="color:#888">Статус:</span><span style="color:#2ecc71">✓ Оплачено</span></div>
                `;
                document.getElementById('paymentFormWrap').style.display = 'none';
                document.getElementById('paymentReceiptWrap').style.display = '';
            } catch (err) {
                document.getElementById('paymentProcessingModal').classList.remove('active');
                errEl.textContent = 'Ошибка соединения с сервером';
                errEl.style.display = 'block';
            }
            this.disabled = false;
        }
    });

    // Кнопка добавления карты на вкладке "Мои карты"
    document.getElementById('addCardBtn')?.addEventListener('click', function() {
        document.getElementById('cardModal').classList.add('active');
    });

    // Форма добавления карты
    document.getElementById('cardForm')?.addEventListener('submit', async function(e) {
        e.preventDefault();
        const cardNum = document.getElementById('cardNumber').value.replace(/\D/g, '');
        const holder = document.getElementById('cardholderName').value.trim();
        const expiry = document.getElementById('cardExpiry').value;
        const isDefault = document.getElementById('cardDefault').checked;

        if (cardNum.length < 13 || cardNum.length > 19) {
            document.getElementById('cardFormError').textContent = 'Неверный номер карты';
            document.getElementById('cardFormError').style.display = 'block';
            return;
        }

        const [expiryMonth, expiryYear] = expiry.split('/').map(Number);

        try {
            const resp = await fetch('/api/cards', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    cardLast4: cardNum.slice(-4),
                    cardHolder: holder,
                    expiryMonth: expiryMonth,
                    expiryYear: expiryYear,
                    isDefault: isDefault
                })
            });

            if (resp.ok) {
                closeCardModal();
                await loadUserCards();
                this.reset();
            } else {
                const data = await resp.json();
                document.getElementById('cardFormError').textContent = data.error || 'Ошибка сохранения карты';
                document.getElementById('cardFormError').style.display = 'block';
            }
        } catch (err) {
            document.getElementById('cardFormError').textContent = 'Ошибка соединения';
            document.getElementById('cardFormError').style.display = 'block';
        }
    });

    function closeCardModal() {
        document.getElementById('cardModal').classList.remove('active');
        document.getElementById('cardFormError').style.display = 'none';
    }

    // История платежей
    async function renderPaymentHistory() {
        try {
            const resp = await fetch('/api/payments');
            const payments = await resp.json();
            const section = document.getElementById('paymentHistorySection');
            const list = document.getElementById('paymentHistoryList');

            if (!payments.length) { section.style.display = 'none'; return; }
            section.style.display = '';

            list.innerHTML = payments.map(p => `
                <div class="payment-history-item">
                    <div>
                        <div style="flex:1">
                            <span class="plan-name">${escapeHtml(PAY_PLAN_NAMES[p.plan] || p.plan)}</span>
                            <span class="payment-date">${formatDateTime(p.created_at)}</span>
                            <div class="payment-status">
                                <i class="fa-img fa-img-check"></i>
                                ${p.status === 'success' ? 'Оплачено' : escapeHtml(p.status)}
                            </div>
                        </div>
                        <div class="payment-amount">${formatMoney(p.amount)}</div>
                    </div>
                    <div class="payment-history-details">
                        <div class="payment-detail">
                            <div class="payment-detail-icon"><i class="fa-img fa-img-lock"></i></div>
                            <div>
                                <div class="payment-detail-label">Карта</div>
                                <div class="payment-detail-value">•••• ${escapeHtml(p.card_last4 || '****')}</div>
                            </div>
                        </div>
                        <div class="payment-detail">
                            <div class="payment-detail-icon"><i class="fa-img fa-img-calendar-alt"></i></div>
                            <div>
                                <div class="payment-detail-label">Действует</div>
                                <div class="payment-detail-value">${formatDate(p.subscription_start)} — ${formatDate(p.subscription_end)}</div>
                            </div>
                        </div>
                    </div>
                </div>
            `).join('');
        } catch (e) {}
    }
    renderPaymentHistory();

    // ========== УДАЛЕНИЕ АККАУНТА ==========
    document.getElementById('deleteAccountBtn')?.addEventListener('click', () => {
        document.getElementById('deleteModal').classList.add('active');
    });

    document.getElementById('cancelDelete')?.addEventListener('click', () => {
        document.getElementById('deleteModal').classList.remove('active');
    });

    document.getElementById('deleteModal')?.addEventListener('click', function (e) {
        if (e.target === this) this.classList.remove('active');
    });

    document.getElementById('confirmDelete')?.addEventListener('click', async () => {
         try {
             const userId = currentUser.id || session.id;
             await fetch('/api/user/' + userId, { method: 'DELETE' });
         } catch (e) {}
         try { await fetch('/api/logout', { method: 'POST' }); } catch (e) {}
         sessionStorage.removeItem(SESSION_KEY);
         window.location.href = 'Гланвая.html';
     });

    // ========== АДМИН-ПАНЕЛЬ ==========
    const ADMIN_EMAIL = 'admin@gmail.com';

    function isAdmin() {
        return currentUserRole === 'admin';
    }

    if (isAdmin()) {
        const adminNavBtn = document.getElementById('adminNavBtn');
        if (adminNavBtn) adminNavBtn.style.display = '';

        const messagesNavBtn = document.getElementById('messagesNavBtn');
        if (messagesNavBtn) messagesNavBtn.style.display = '';

        const telegramNavBtn = document.getElementById('telegramNavBtn');
        if (telegramNavBtn) telegramNavBtn.style.display = '';

        if (document.getElementById('adminTableBody')) renderAdminPanel();
        if (document.getElementById('messagesContainer')) renderMessages();
        if (document.getElementById('telegramContainer')) renderTelegramMessages();
        if (document.getElementById('trainersTableBody')) renderTrainers();
    }

    // ========== ВКЛАДКА "МОИ ОБРАЩЕНИЯ" (для всех пользователей) ==========
     const SEEN_REPLIES_KEY = 'platinum_seen_replies_' + (currentUser && (currentUser.id || session.id));

    function getSeenReplyTs() {
        const v = localStorage.getItem(SEEN_REPLIES_KEY);
        return v ? Number(v) : 0;
    }
    function markRepliesSeen() {
        localStorage.setItem(SEEN_REPLIES_KEY, String(Date.now()));
        const badge = document.getElementById('myMsgBadge');
        if (badge) badge.style.display = 'none';
    }

    async function updateMyMsgBadge() {
        const badge = document.getElementById('myMsgBadge');
        if (!badge) return;
        try {
            const resp = await fetch('/api/messages/my');
            if (!resp.ok) return;
            const msgs = await resp.json();
            const seenTs = getSeenReplyTs();
            const unseen = msgs.filter(m => m.reply && m.reply_date && new Date(m.reply_date).getTime() > seenTs).length;
            if (unseen > 0) { badge.textContent = unseen; badge.style.display = ''; }
            else { badge.style.display = 'none'; }
        } catch (e) {}
    }

    // Сброс бейджа при открытии вкладки
    const myMsgNavBtn = document.querySelector('.cabinet-nav-item[data-tab="my-messages"]');
    if (myMsgNavBtn) {
        myMsgNavBtn.addEventListener('click', function() {
            markRepliesSeen();
        });
    }

    async function renderMyMessages() {
        const container = document.getElementById('myMessagesContainer');
        if (!container) return;
        let msgs = [];
        try {
            const resp = await fetch('/api/messages/my');
            if (resp.ok) msgs = await resp.json();
        } catch (e) {}

        // Просмотр вкладки = пометить все текущие ответы как увиденные
        markRepliesSeen();

        if (!msgs.length) {
            container.innerHTML = '<div style="text-align:center;padding:40px;color:#888"><i class="fa-img fa-img-inbox" style="font-size:3rem;margin-bottom:16px;display:block"></i>Вы пока не отправляли сообщений.<br><a href="Гланвая.html#contact" style="color:#3498db">Написать в поддержку →</a></div>';
            return;
        }

        container.innerHTML = msgs.map(m => `
            <div class="msg-card">
                <div class="msg-header">
                    <div class="msg-sender">
                        <i class="fa-img fa-img-paper-plane"></i>
                        <strong>Ваше обращение</strong>
                    </div>
                    <span class="msg-date">${escapeHtml(formatDateTime(m.date))}</span>
                </div>
                <div class="msg-body">${escapeHtml(m.message)}</div>
                ${m.reply ? `
                    <div class="msg-reply" style="margin-top:12px;padding:12px 14px;border-left:3px solid #2ecc71;background:rgba(46,204,113,.08);border-radius:6px">
                        <div style="font-size:12px;color:#2ecc71;margin-bottom:6px"><i class="fa-img fa-img-check-double"></i> Ответ администратора · ${escapeHtml(formatDateTime(m.reply_date))}</div>
                        <div>${escapeHtml(m.reply)}</div>
                    </div>
                ` : `
                    <div style="margin-top:10px;font-size:13px;color:#f39c12"><i class="fa-img fa-img-clock"></i> Ожидает ответа администратора</div>
                `}
            </div>
        `).join('');
    }
    // Рендер вкладки запускается при её открытии; при загрузке кабинета
    // только обновляем бейдж непрочитанных ответов.
    updateMyMsgBadge();
    // Привяжем рендер к клику по вкладке
    if (myMsgNavBtn) {
        myMsgNavBtn.addEventListener('click', renderMyMessages);
    }

    async function renderAdminPanel() {
         const planNames = { basic: 'Базовый', standard: 'Стандарт', premium: 'Премиум' };
         let allUsers = [];
         try {
             const resp = await fetch('/api/users');
             allUsers = await resp.json();
         } catch (e) { return; }

         // Статистика
         document.getElementById('adminTotalUsers').textContent = allUsers.length;
         const withSub = allUsers.filter(u => u.subscription && planNames[u.subscription]).length;
         document.getElementById('adminWithSub').textContent = withSub;
         document.getElementById('adminWithoutSub').textContent = allUsers.length - withSub;

         // Таблица
         const tbody = document.getElementById('adminTableBody');
         tbody.innerHTML = '';

         const currentUserId = currentUser.id || session.id;
         allUsers.forEach(u => {
             const tr = document.createElement('tr');
             const isMe = u.id === currentUserId;
             tr.innerHTML = `
                 <td>${Number(u.id) || ''}</td>
                 <td>${escapeHtml(u.first_name || '—')}</td>
                 <td>${escapeHtml(u.last_name || '—')}</td>
                 <td>${escapeHtml(u.email || '—')}</td>
                 <td>${escapeHtml(u.phone || '—')}</td>
                 <td>${escapeHtml(formatDate(u.birthdate))}</td>
                 <td>${escapeHtml(formatDateTime(u.created_at))}</td>
                 <td>${planNames[u.subscription] || '<span style="color:#888">Нет</span>'}</td>
                 <td class="admin-actions">
                     <button class="btn-icon btn-admin-edit" title="Редактировать профиль" data-id="${Number(u.id) || ''}"><i class="fa-img fa-img-edit"></i></button>
                     <button class="btn-icon btn-admin-password" title="Сменить пароль" data-id="${Number(u.id) || ''}"><i class="fa-img fa-img-key"></i></button>
                     ${!isMe ? `<button class="btn-icon btn-admin-delete" title="Удалить" data-id="${Number(u.id) || ''}"><i class="fa-img fa-img-trash-alt"></i></button>` : '<span style="color:#d4af37;font-size:12px">Вы</span>'}
                 </td>
             `;
             tbody.appendChild(tr);
         });

        // Кнопки удаления
        tbody.querySelectorAll('.btn-admin-delete').forEach(btn => {
            btn.addEventListener('click', async function () {
                const uid = Number(this.dataset.id);
                if (!confirm('Удалить этого пользователя?')) return;
                try {
                    await fetch('/api/user/' + uid, { method: 'DELETE' });
                    renderAdminPanel();
                } catch (e) {}
            });
        });

        // Кнопки редактирования — открываем модал
        tbody.querySelectorAll('.btn-admin-edit').forEach(btn => {
            btn.addEventListener('click', function () {
                const uid = Number(this.dataset.id);
                const user = allUsers.find(u => u.id === uid);
                if (!user) return;
                openAdminEditModal(user);
            });
        });

        // Кнопки смены пароля — открываем модал
        tbody.querySelectorAll('.btn-admin-password').forEach(btn => {
            btn.addEventListener('click', function () {
                const uid = Number(this.dataset.id);
                const user = allUsers.find(u => u.id === uid);
                if (!user) return;
                openAdminPasswordModal(user);
            });
        });
    }

    // ===== ТРЕНЕРЫ (АДМИН) =====
    async function renderTrainers() {
        const tbody = document.getElementById('trainersTableBody');
        if (!tbody) return;

        let trainers = [];
        try {
            const resp = await fetch('/api/admin/trainers');
            if (!resp.ok) throw new Error();
            trainers = await resp.json();
        } catch (e) {
            tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;padding:40px;color:#e74c3c">Не удалось загрузить список тренеров</td></tr>';
            return;
        }

        const totalEl = document.getElementById('trainerTotal');
        if (totalEl) totalEl.textContent = trainers.length;
        const traineesEl = document.getElementById('trainerTraineesTotal');
        if (traineesEl) {
            traineesEl.textContent = trainers.reduce((sum, t) => sum + (Number(t.trainees_count) || 0), 0);
        }

        if (!trainers.length) {
            tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;padding:40px;color:#888">Тренеров пока нет</td></tr>';
            return;
        }

        tbody.innerHTML = trainers.map(t => `
            <tr>
                <td>${Number(t.id) || ''}</td>
                <td><strong>${escapeHtml(t.name || '—')}</strong></td>
                <td>${escapeHtml(t.email || '—')}</td>
                <td>${escapeHtml(t.phone || '—')}</td>
                <td>${escapeHtml(t.specialization || '—')}</td>
                <td>${escapeHtml(t.experience || '—')}</td>
                <td>${Number(t.trainees_count) || 0}</td>
                <td>${escapeHtml(formatDate(t.created_at))}</td>
                <td class="admin-actions">
                    <button class="btn-icon btn-admin-edit-trainer" title="Редактировать" data-id="${Number(t.id) || ''}"><i class="fa-img fa-img-edit"></i></button>
                    <button class="btn-icon btn-admin-delete-trainer" title="Удалить" data-id="${Number(t.id) || ''}"><i class="fa-img fa-img-trash-alt"></i></button>
                </td>
            </tr>
        `).join('');

        tbody.querySelectorAll('.btn-admin-edit-trainer').forEach(btn => {
            btn.addEventListener('click', function () {
                const trainer = trainers.find(t => t.id === Number(this.dataset.id));
                if (trainer) openAdminTrainerEditModal(trainer);
            });
        });

        tbody.querySelectorAll('.btn-admin-delete-trainer').forEach(btn => {
            btn.addEventListener('click', async function () {
                const trainerId = Number(this.dataset.id);
                if (!confirm('Удалить тренера? Его подопечные и планы будут удалены.')) return;
                try {
                    const resp = await fetch('/api/admin/trainers/' + trainerId, { method: 'DELETE' });
                    if (!resp.ok) {
                        const data = await resp.json().catch(() => ({}));
                        alert(data.error || 'Ошибка удаления');
                        return;
                    }
                    await renderTrainers();
                } catch (err) {
                    alert('Ошибка соединения с сервером');
                }
            });
        });
    }

    function openAdminTrainerEditModal(trainer) {
        const modal = document.getElementById('adminTrainerEditModal');
        if (!modal) return;
        const form = document.getElementById('adminTrainerEditForm');
        form.elements.id.value = trainer.id;
        form.elements.name.value = trainer.name || '';
        form.elements.email.value = trainer.email || '';
        form.elements.phone.value = trainer.phone || '';
        form.elements.specialization.value = trainer.specialization || '';
        form.elements.experience.value = trainer.experience || '';
        form.elements.newPassword.value = '';
        const msg = document.getElementById('adminTrainerEditMsg');
        if (msg) { msg.textContent = ''; msg.style.color = '#2ecc71'; }
        modal.classList.add('active');
    }

    document.getElementById('adminTrainerEditCancel')?.addEventListener('click', () => {
        document.getElementById('adminTrainerEditModal').classList.remove('active');
    });

    document.getElementById('adminTrainerEditModal')?.addEventListener('click', function (e) {
        if (e.target === this) this.classList.remove('active');
    });

    document.getElementById('adminTrainerEditForm')?.addEventListener('submit', async function (e) {
        e.preventDefault();
        const form = e.target;
        const fields = form.elements;
        const msg = document.getElementById('adminTrainerEditMsg');
        const trainerId = Number(fields.id.value);
        const newPassword = fields.newPassword.value.trim();
        const payload = {
            name: fields.name.value.trim(),
            email: fields.email.value.trim().toLowerCase(),
            phone: fields.phone.value.trim(),
            specialization: fields.specialization.value.trim(),
            experience: fields.experience.value.trim()
        };
        if (newPassword) payload.newPassword = newPassword;

        try {
            const resp = await fetch('/api/admin/trainers/' + trainerId, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await resp.json().catch(() => ({}));
            if (!resp.ok) {
                if (msg) { msg.textContent = data.error || 'Ошибка сохранения'; msg.style.color = '#e74c3c'; }
                return;
            }
            if (msg) { msg.textContent = '✓ Сохранено'; msg.style.color = '#2ecc71'; }
            setTimeout(() => {
                document.getElementById('adminTrainerEditModal').classList.remove('active');
                renderTrainers();
            }, 600);
        } catch (err) {
            if (msg) { msg.textContent = 'Ошибка соединения с сервером'; msg.style.color = '#e74c3c'; }
        }
    });

    document.getElementById('addTrainerForm')?.addEventListener('submit', async function (e) {
        e.preventDefault();
        const form = e.target;
        const fields = form.elements;
        const msg = document.getElementById('addTrainerMsg');
        const payload = {
            name: fields.name.value.trim(),
            email: fields.email.value.trim().toLowerCase(),
            password: fields.password.value,
            phone: fields.phone.value.trim(),
            specialization: fields.specialization.value.trim(),
            experience: fields.experience.value.trim()
        };

        if (msg) { msg.textContent = ''; msg.style.color = '#2ecc71'; }
        try {
            const resp = await fetch('/api/admin/trainers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await resp.json().catch(() => ({}));
            if (!resp.ok) {
                if (msg) { msg.textContent = data.error || 'Ошибка добавления'; msg.style.color = '#e74c3c'; }
                return;
            }
            form.reset();
            if (msg) { msg.textContent = '✓ Тренер добавлен'; msg.style.color = '#2ecc71'; }
            await renderTrainers();
            setTimeout(() => { if (msg) msg.textContent = ''; }, 3000);
        } catch (err) {
            if (msg) { msg.textContent = 'Ошибка соединения с сервером'; msg.style.color = '#e74c3c'; }
        }
    });

    // ===== МОДАЛ: РЕДАКТИРОВАНИЕ ПРОФИЛЯ (АДМИН) =====
    function openAdminEditModal(user) {
        const modal = document.getElementById('adminEditModal');
        const form = document.getElementById('adminEditForm');
        form.querySelector('[name="id"]').value = user.id;
        form.querySelector('[name="first_name"]').value = user.first_name || '';
        form.querySelector('[name="last_name"]').value = user.last_name || '';
        form.querySelector('[name="email"]').value = user.email || '';
        form.querySelector('[name="phone"]').value = user.phone || '';
        form.querySelector('[name="birthdate"]').value = user.birthdate || '';
        form.querySelector('[name="subscription"]').value = ['basic','standard','premium'].includes(user.subscription) ? user.subscription : 'none';
        form.querySelector('[name="newPassword"]').value = '';
        document.getElementById('adminEditMsg').textContent = '';
        modal.classList.add('active');
    }
    document.getElementById('adminEditCancel')?.addEventListener('click', () => {
        document.getElementById('adminEditModal').classList.remove('active');
    });
    document.getElementById('adminEditModal')?.addEventListener('click', function (e) {
        if (e.target === this) this.classList.remove('active');
    });
    document.getElementById('adminEditForm')?.addEventListener('submit', async function (e) {
        e.preventDefault();
        const msg = document.getElementById('adminEditMsg');
        const uid = Number(this.querySelector('[name="id"]').value);
        const payload = {
            first_name: this.first_name.value.trim(),
            last_name: this.last_name.value.trim(),
            email: this.email.value.trim().toLowerCase(),
            phone: this.phone.value.trim(),
            birthdate: this.birthdate.value || '',
            subscription: this.subscription.value
        };
        const newPassword = (this.newPassword.value || '').trim();
        if (newPassword && newPassword.length < 8) {
            msg.textContent = 'Пароль должен быть не менее 8 символов';
            msg.style.color = '#e74c3c';
            return;
        }
        try {
            const resp = await fetch('/api/user/' + uid, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await resp.json().catch(() => ({}));
            if (!resp.ok) {
                msg.textContent = data.error || 'Ошибка сохранения';
                msg.style.color = '#e74c3c';
                return;
            }
             if (uid === currentUser.id || uid === session.id) {
                 currentUser = data.user;
                 setSession(currentUser);
                 renderProfile();
             }

            // Если задан новый пароль — обновляем его отдельным запросом
            if (newPassword) {
                const pResp = await fetch('/api/user/' + uid + '/password', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ newPassword })
                });
                const pData = await pResp.json().catch(() => ({}));
                if (!pResp.ok) {
                    msg.textContent = 'Профиль сохранён, но пароль не обновлён: ' + (pData.error || 'ошибка');
                    msg.style.color = '#e74c3c';
                    return;
                }
            }

            msg.textContent = newPassword ? '✓ Сохранено (пароль обновлён)' : '✓ Сохранено';
            msg.style.color = '#2ecc71';
            setTimeout(() => {
                document.getElementById('adminEditModal').classList.remove('active');
                renderAdminPanel();
            }, 600);
        } catch (err) {
            msg.textContent = 'Ошибка соединения';
            msg.style.color = '#e74c3c';
        }
    });

    // ===== МОДАЛ: СМЕНА ПАРОЛЯ (АДМИН) =====
    function openAdminPasswordModal(user) {
        const modal = document.getElementById('adminPasswordModal');
        const form = document.getElementById('adminPasswordForm');
        form.querySelector('[name="id"]').value = user.id;
        form.querySelector('[name="newPassword"]').value = '';
        document.getElementById('adminPasswordUserInfo').textContent =
            `${user.first_name || ''} ${user.last_name || ''} · ${user.email || ''}`.trim();
        document.getElementById('adminPasswordMsg').textContent = '';
        modal.classList.add('active');
    }
    document.getElementById('adminPasswordCancel')?.addEventListener('click', () => {
        document.getElementById('adminPasswordModal').classList.remove('active');
    });
    document.getElementById('adminPasswordModal')?.addEventListener('click', function (e) {
        if (e.target === this) this.classList.remove('active');
    });
    document.getElementById('adminPasswordForm')?.addEventListener('submit', async function (e) {
        e.preventDefault();
        const msg = document.getElementById('adminPasswordMsg');
        const uid = Number(this.querySelector('[name="id"]').value);
        const newPassword = this.newPassword.value;
        if (newPassword.length < 8) {
            msg.textContent = 'Минимум 8 символов';
            msg.style.color = '#e74c3c';
            return;
        }
        try {
            const resp = await fetch('/api/user/' + uid + '/password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ newPassword })
            });
            const data = await resp.json().catch(() => ({}));
            if (!resp.ok) {
                msg.textContent = data.error || 'Ошибка';
                msg.style.color = '#e74c3c';
                return;
            }
            msg.textContent = '✓ Пароль обновлён';
            msg.style.color = '#2ecc71';
            setTimeout(() => {
                document.getElementById('adminPasswordModal').classList.remove('active');
            }, 700);
        } catch (err) {
            msg.textContent = 'Ошибка соединения';
            msg.style.color = '#e74c3c';
        }
    });

    // Поиск в админ-таблице
    const adminSearchInput = document.getElementById('adminSearch');
    if (adminSearchInput) {
        adminSearchInput.addEventListener('input', function () {
            const q = this.value.toLowerCase();
            const rows = document.querySelectorAll('#adminTableBody tr');
            rows.forEach(row => {
                const text = row.textContent.toLowerCase();
                row.style.display = text.includes(q) ? '' : 'none';
            });
        });
    }

    // ========== ВКЛАДКА СООБЩЕНИЙ ==========
    async function fetchMessages() {
        try {
            const resp = await fetch('/api/messages');
            return await resp.json();
        } catch (e) { return []; }
    }

    async function updateMsgBadge() {
        const msgs = await fetchMessages();
        const unread = msgs.filter(m => !m.read).length;
        const badge = document.getElementById('msgBadge');
        if (unread > 0) {
            badge.textContent = unread;
            badge.style.display = 'inline-block';
        } else {
            badge.style.display = 'none';
        }
    }

    async function renderMessages() {
        const msgs = await fetchMessages();
        const container = document.getElementById('messagesContainer');

        // Статистика
        document.getElementById('msgTotal').textContent = msgs.length;
        const unread = msgs.filter(m => !m.read).length;
        document.getElementById('msgUnread').textContent = unread;
        updateMsgBadge();

        if (msgs.length === 0) {
            container.innerHTML = '<div style="text-align:center;padding:40px;color:#888"><i class="fa-img fa-img-inbox" style="font-size:3rem;margin-bottom:16px;display:block"></i>Нет сообщений</div>';
            return;
        }

        // Отображаем от новых к старым
        const sorted = [...msgs].reverse();
        container.innerHTML = sorted.map(m => `
            <div class="msg-card ${m.read ? '' : 'msg-unread'}" data-id="${Number(m.id) || ''}">
                <div class="msg-header">
                    <div class="msg-sender">
                        <i class="fa-img fa-img-user-circle"></i>
                        <strong>${escapeHtml(m.name)}</strong>
                        ${!m.read ? '<span class="msg-new-badge">Новое</span>' : ''}
                    </div>
                    <span class="msg-date">${escapeHtml(formatDateTime(m.date))}</span>
                </div>
                <div class="msg-contacts">
                    <span><i class="fa-img fa-img-phone"></i> ${escapeHtml(m.phone)}</span>
                    <span><i class="fa-img fa-img-envelope"></i> ${escapeHtml(m.email)}</span>
                </div>
                <div class="msg-body">${escapeHtml(m.message)}</div>
                ${m.reply ? `
                    <div class="msg-reply" style="margin-top:10px;padding:10px 14px;border-left:3px solid #2ecc71;background:rgba(46,204,113,.08);border-radius:6px">
                        <div style="font-size:12px;color:#2ecc71;margin-bottom:4px"><i class="fa-img fa-img-check-double"></i> Ответ отправлен ${escapeHtml(formatDateTime(m.reply_date))}</div>
                        <div>${escapeHtml(m.reply)}</div>
                    </div>
                ` : ''}
                <div class="msg-actions">
                    ${!m.read ? `<button class="btn-icon msg-mark-read" data-id="${Number(m.id) || ''}" title="Прочитано"><i class="fa-img fa-img-check"></i></button>` : `<span style="color:#2ecc71;font-size:12px"><i class="fa-img fa-img-check-double"></i> Прочитано</span>`}
                    <button class="btn-icon msg-reply-toggle" data-id="${Number(m.id) || ''}" title="${m.reply ? 'Изменить ответ' : 'Ответить'}"><i class="fa-img fa-img-envelope"></i></button>
                    <button class="btn-icon btn-admin-delete msg-delete" data-id="${Number(m.id) || ''}" title="Удалить"><i class="fa-img fa-img-trash-alt"></i></button>
                </div>
                <div class="msg-reply-form" data-id="${Number(m.id) || ''}" style="display:none;margin-top:10px">
                    <textarea class="msg-reply-text" rows="3" placeholder="Ваш ответ клиенту..." style="width:100%;padding:8px;border-radius:6px;border:1px solid #444;background:#1a1a1a;color:#fff;font-family:inherit">${escapeHtml(m.reply || '')}</textarea>
                    <button class="btn btn-primary msg-reply-send" data-id="${Number(m.id) || ''}" style="margin-top:8px">Отправить ответ</button>
                    <span class="msg-reply-status" style="margin-left:10px;font-size:13px"></span>
                </div>
            </div>
        `).join('');

        // Отметить как прочитанное
        container.querySelectorAll('.msg-mark-read').forEach(btn => {
            btn.addEventListener('click', async function() {
                const id = Number(this.dataset.id);
                try {
                    await fetch('/api/messages/' + id + '/read', { method: 'PUT' });
                    renderMessages();
                } catch (e) {}
            });
        });

        // Удалить сообщение
        container.querySelectorAll('.msg-delete').forEach(btn => {
            btn.addEventListener('click', async function() {
                const id = Number(this.dataset.id);
                if (!confirm('Удалить сообщение?')) return;
                try {
                    await fetch('/api/messages/' + id, { method: 'DELETE' });
                    renderMessages();
                } catch (e) {}
            });
        });

        // Показать/скрыть форму ответа
        container.querySelectorAll('.msg-reply-toggle').forEach(btn => {
            btn.addEventListener('click', function() {
                const id = this.dataset.id;
                const form = container.querySelector(`.msg-reply-form[data-id="${id}"]`);
                if (form) form.style.display = form.style.display === 'none' ? '' : 'none';
            });
        });

        // Отправить ответ
        container.querySelectorAll('.msg-reply-send').forEach(btn => {
            btn.addEventListener('click', async function() {
                const id = Number(this.dataset.id);
                const form = container.querySelector(`.msg-reply-form[data-id="${id}"]`);
                const ta = form.querySelector('.msg-reply-text');
                const status = form.querySelector('.msg-reply-status');
                const reply = ta.value.trim();
                if (!reply) { status.textContent = 'Введите текст ответа'; status.style.color = '#e74c3c'; return; }
                this.disabled = true;
                try {
                    const resp = await fetch('/api/messages/' + id + '/reply', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ reply })
                    });
                    if (resp.ok) {
                        status.textContent = '✓ Ответ отправлен';
                        status.style.color = '#2ecc71';
                        setTimeout(() => renderMessages(), 600);
                    } else {
                        const data = await resp.json().catch(() => ({}));
                        status.textContent = data.error || 'Ошибка отправки';
                        status.style.color = '#e74c3c';
                        this.disabled = false;
                    }
                } catch (e) {
                    status.textContent = 'Ошибка соединения';
                    status.style.color = '#e74c3c';
                    this.disabled = false;
                }
            });
        });
    }

    // Поиск по сообщениям
    const msgSearchInput = document.getElementById('msgSearch');
    if (msgSearchInput) {
        msgSearchInput.addEventListener('input', function() {
            const q = this.value.toLowerCase();
            const cards = document.querySelectorAll('#messagesContainer .msg-card');
            cards.forEach(card => {
                const text = card.textContent.toLowerCase();
                card.style.display = text.includes(q) ? '' : 'none';
            });
        });
    }

    // ========== ВКЛАДКА TELEGRAM ==========
    async function fetchTelegramMessages() {
        try {
            const resp = await fetch('/api/telegram-messages');
            return await resp.json();
        } catch (e) { return []; }
    }

    async function updateTgBadge() {
        const msgs = await fetchTelegramMessages();
        const unanswered = msgs.filter(m => !m.reply).length;
        const badge = document.getElementById('tgBadge');
        if (unanswered > 0) {
            badge.textContent = unanswered;
            badge.style.display = '';
        } else {
            badge.style.display = 'none';
        }
    }

    async function renderTelegramMessages() {
        const msgs = await fetchTelegramMessages();
        const container = document.getElementById('telegramContainer');

        document.getElementById('tgTotal').textContent = msgs.length;
        const unanswered = msgs.filter(m => !m.reply).length;
        document.getElementById('tgUnanswered').textContent = unanswered;
        updateTgBadge();

        if (msgs.length === 0) {
            container.innerHTML = '<div style="text-align:center;padding:40px;color:#888"><i class="fa-img fa-img-telegram" style="font-size:3rem;margin-bottom:16px;display:block"></i>Нет Telegram-обращений</div>';
            return;
        }

        container.innerHTML = msgs.map(m => `
            <div class="msg-card ${m.read ? '' : 'msg-unread'}" data-id="${Number(m.id) || ''}">
                <div class="msg-header">
                    <div class="msg-sender">
                        <i class="fa-img fa-img-telegram"></i>
                        <strong>${escapeHtml(m.first_name || '')} ${escapeHtml(m.last_name || '')}</strong>
                        ${m.username ? '<span style="color:#888;font-size:13px">@' + escapeHtml(m.username) + '</span>' : ''}
                        ${!m.reply ? '<span class="msg-new-badge">Без ответа</span>' : ''}
                    </div>
                    <span class="msg-date">${escapeHtml(formatDateTime(m.date))}</span>
                </div>
                <div class="msg-body">${escapeHtml(m.message)}</div>
                ${m.reply ? `
                    <div class="msg-reply" style="margin-top:10px;padding:10px 14px;border-left:3px solid #2ecc71;background:rgba(46,204,113,.08);border-radius:6px">
                        <div style="font-size:12px;color:#2ecc71;margin-bottom:4px"><i class="fa-img fa-img-check-double"></i> Ответ ${m.reply_sent ? 'доставлен' : 'ожидает отправки'} ${escapeHtml(formatDateTime(m.reply_date))}</div>
                        <div>${escapeHtml(m.reply)}</div>
                    </div>
                ` : ''}
                <div class="msg-actions">
                    <button class="btn-icon tg-reply-toggle" data-id="${Number(m.id) || ''}" title="${m.reply ? 'Изменить ответ' : 'Ответить'}"><i class="fa-img fa-img-envelope"></i></button>
                    <button class="btn-icon btn-admin-delete tg-delete" data-id="${Number(m.id) || ''}" title="Удалить"><i class="fa-img fa-img-trash-alt"></i></button>
                </div>
                <div class="tg-reply-form" data-id="${Number(m.id) || ''}" style="display:none;margin-top:10px">
                    <textarea class="tg-reply-text" rows="3" placeholder="Ваш ответ клиенту в Telegram..." style="width:100%;padding:8px;border-radius:6px;border:1px solid #444;background:#1a1a1a;color:#fff;font-family:inherit">${escapeHtml(m.reply || '')}</textarea>
                    <button class="btn btn-primary tg-reply-send" data-id="${Number(m.id) || ''}" style="margin-top:8px">Отправить в Telegram</button>
                    <span class="tg-reply-status" style="margin-left:10px;font-size:13px"></span>
                </div>
            </div>
        `).join('');

        // Удалить
        container.querySelectorAll('.tg-delete').forEach(btn => {
            btn.addEventListener('click', async function() {
                const id = Number(this.dataset.id);
                if (!confirm('Удалить Telegram-сообщение?')) return;
                try {
                    await fetch('/api/telegram-messages/' + id, { method: 'DELETE' });
                    renderTelegramMessages();
                } catch (e) {}
            });
        });

        // Показать/скрыть форму ответа
        container.querySelectorAll('.tg-reply-toggle').forEach(btn => {
            btn.addEventListener('click', function() {
                const id = this.dataset.id;
                const form = container.querySelector(`.tg-reply-form[data-id="${id}"]`);
                if (form) form.style.display = form.style.display === 'none' ? '' : 'none';
            });
        });

        // Отправить ответ
        container.querySelectorAll('.tg-reply-send').forEach(btn => {
            btn.addEventListener('click', async function() {
                const id = Number(this.dataset.id);
                const form = container.querySelector(`.tg-reply-form[data-id="${id}"]`);
                const ta = form.querySelector('.tg-reply-text');
                const status = form.querySelector('.tg-reply-status');
                const reply = ta.value.trim();
                if (!reply) { status.textContent = 'Введите текст ответа'; status.style.color = '#e74c3c'; return; }
                this.disabled = true;
                try {
                    const resp = await fetch('/api/telegram-messages/' + id + '/reply', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ reply })
                    });
                    if (resp.ok) {
                        status.textContent = '✓ Ответ будет отправлен в Telegram';
                        status.style.color = '#2ecc71';
                        setTimeout(() => renderTelegramMessages(), 600);
                    } else {
                        const data = await resp.json().catch(() => ({}));
                        status.textContent = data.error || 'Ошибка';
                        status.style.color = '#e74c3c';
                        this.disabled = false;
                    }
                } catch (e) {
                    status.textContent = 'Ошибка соединения';
                    status.style.color = '#e74c3c';
                    this.disabled = false;
                }
            });
        });
    }
}

// Заполнить профиль
function renderProfile() {
    if (!currentUser) return;
    
    const fullName = currentUserRole === 'trainer' 
        ? currentUser.name 
        : `${currentUser.first_name || ''} ${currentUser.last_name || ''}`.trim();
    const initials = `${(currentUser.first_name || currentUser.name || '')[0] || ''}${(currentUser.last_name || '')[0] || ''}`.toUpperCase();

    const profileName = document.getElementById('profileName');
    if (profileName) profileName.textContent = fullName || '—';
    const profileEmail = document.getElementById('profileEmail');
    if (profileEmail) profileEmail.textContent = currentUser.email || '—';
    const profileSince = document.getElementById('profileSince');
    if (profileSince) profileSince.textContent = 'С ' + formatDate(currentUser.created_at);
    const profileAvatar = document.getElementById('profileAvatar');
    if (profileAvatar) {
        profileAvatar.innerHTML = initials
            ? `<span class="avatar-initials">${initials}</span>`
            : '<i class="fa-img fa-img-user"></i>';
    }

    const welcomeName = document.getElementById('welcomeName');
    if (welcomeName) welcomeName.textContent = currentUser.first_name || currentUser.name || 'пользователь';

    // Не показываем поля редактирования для тренера
    if (currentUserRole !== 'trainer' && document.getElementById('editForm')) {
        document.getElementById('infoFirstName').textContent = currentUser.first_name || '—';
        document.getElementById('infoLastName').textContent = currentUser.last_name || '—';
        document.getElementById('infoEmail').textContent = currentUser.email || '—';
        document.getElementById('infoPhone').textContent = currentUser.phone || '—';
        document.getElementById('infoBirthdate').textContent = formatDate(currentUser.birthdate);
        document.getElementById('infoCreated').textContent = formatDateTime(currentUser.created_at);

        // Форма редактирования
        document.getElementById('editFirstName').value = currentUser.first_name || '';
        document.getElementById('editLastName').value = currentUser.last_name || '';
        document.getElementById('editEmail').value = currentUser.email || '';
        document.getElementById('editPhone').value = currentUser.phone || '';
        document.getElementById('editBirthdate').value = currentUser.birthdate || '';

        // Абонемент
        renderSubscription();
    }
}

function renderSubscription() {
     if (!currentUser || currentUserRole === 'trainer') return;
     if (!document.getElementById('subTitle')) return;

     const plan = currentUser.subscription;
     const until = currentUser.subscription_until;
     const subIcon = document.querySelector('.sub-icon');
     const subTitle = document.getElementById('subTitle');
     const subDesc = document.getElementById('subDesc');
     const subUntil = document.getElementById('subUntil');

     const planNames = { basic: 'Базовый', standard: 'Стандарт', premium: 'Премиум' };
     const planPrices = { basic: '2 500 сом/мес', standard: '4 500 сом/мес', premium: '7 000 сом/мес' };

     const isActive = plan && planNames[plan] && until && new Date(until) > new Date();

    if (isActive) {
        subIcon.classList.remove('inactive');
        subIcon.classList.add('active-sub');
        subTitle.textContent = `Абонемент «${planNames[plan]}» активен`;
        subDesc.textContent = `Стоимость: ${planPrices[plan]}`;
        subUntil.textContent = `Действует до: ${formatDate(until)}`;
        subUntil.style.color = '#2ecc71';

        document.querySelectorAll('.price-card').forEach(card => {
            card.classList.remove('current-plan');
            if (card.dataset.plan === plan) {
                card.classList.add('current-plan');
                card.querySelector('.btn-select-plan').textContent = 'Продлить';
                card.querySelector('.btn-select-plan').disabled = false;
            } else {
                card.querySelector('.btn-select-plan').textContent = 'Оплатить';
                card.querySelector('.btn-select-plan').disabled = false;
            }
        });
    } else if (plan && planNames[plan] && until) {
        subIcon.classList.add('inactive');
        subIcon.classList.remove('active-sub');
        subTitle.textContent = `Абонемент «${planNames[plan]}» истёк`;
        subDesc.textContent = 'Продлите абонемент для доступа ко всем возможностям клуба';
        subUntil.textContent = `Истёк: ${formatDate(until)}`;
        subUntil.style.color = '#e74c3c';
        document.querySelectorAll('.price-card').forEach(card => {
            card.classList.remove('current-plan');
            card.querySelector('.btn-select-plan').textContent = 'Оплатить';
            card.querySelector('.btn-select-plan').disabled = false;
        });
    } else {
        subIcon.classList.add('inactive');
        subIcon.classList.remove('active-sub');
        subTitle.textContent = 'Абонемент не активен';
        subDesc.textContent = 'Выберите подходящий абонемент для доступа ко всем возможностям клуба';
        subUntil.textContent = '';
        document.querySelectorAll('.price-card').forEach(card => {
            card.classList.remove('current-plan');
            card.querySelector('.btn-select-plan').textContent = 'Оплатить';
            card.querySelector('.btn-select-plan').disabled = false;
        });
    }
}

// ===== УПРАВЛЕНИЕ КАРТАМИ =====

let userCards = [];
let editingCardId = null;

function maskCardNumber(number) {
    const clean = number.replace(/\D/g, '');
    return clean.slice(-4).padStart(clean.length, '*').replace(/(.{4})/g, '$1 ').trim();
}

function getCardType(number) {
    const clean = number.replace(/\D/g, '');
    if (/^4/.test(clean)) return 'visa';
    if (/^5[1-5]/.test(clean)) return 'mastercard';
    if (/^6011/.test(clean)) return 'discover';
    return 'other';
}

function loadUserCards() {
    if (!document.getElementById('cardsTableBody')) return;
    const stored = localStorage.getItem('user_cards_' + session.id);
    userCards = stored ? JSON.parse(stored) : [];
    renderCardsTable();
}

function saveUserCards() {
    localStorage.setItem('user_cards_' + session.id, JSON.stringify(userCards));
}

function renderCardsTable() {
    const tbody = document.getElementById('cardsTableBody');
    if (!tbody) return;

    if (userCards.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" style="text-align: center; padding: 40px; color: #888;">
                    Нет сохранённых карт. <a href="#" onclick="openCardModal(); return false;" style="color: #d4af37; text-decoration: underline;">Добавить первую карту</a>
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = userCards.map(card => `
        <tr>
            <td class="card-number">${maskCardNumber(card.cardNumber)}</td>
            <td><span class="card-type">${card.cardType.toUpperCase()}</span></td>
            <td>${escapeHtml(card.cardholderName)}</td>
            <td>${escapeHtml(card.cardExpiry)}</td>
            <td class="card-status">
                <span class="card-status-${card.isActive ? 'active' : 'inactive'}">
                    ${card.isActive ? '✓ Активна' : '○ Неактивна'}
                </span>
            </td>
            <td>
                <div class="card-actions">
                    <button class="btn-card-icon" onclick="editCard('${card.id}'); return false;" title="Редактировать">
                        <i class="fa-img fa-img-edit"></i>
                    </button>
                    <button class="btn-card-icon btn-card-delete" onclick="deleteCard('${card.id}'); return false;" title="Удалить">
                        <i class="fa-img fa-img-trash-alt"></i>
                    </button>
                </div>
            </td>
        </tr>
    `).join('');
}

function openCardModal() {
    editingCardId = null;
    document.getElementById('cardModalTitle').textContent = 'Добавить карту';
    document.getElementById('cardForm').reset();
    document.getElementById('cardFormError').style.display = 'none';
    document.getElementById('cardModal').classList.add('active');
}

function closeCardModal() {
    document.getElementById('cardModal').classList.remove('active');
    editingCardId = null;
    document.getElementById('cardForm').reset();
}

function editCard(cardId) {
    const card = userCards.find(c => c.id === cardId);
    if (!card) return;
    
    editingCardId = cardId;
    document.getElementById('cardModalTitle').textContent = 'Редактировать карту';
    document.getElementById('cardNumber').value = card.cardNumber;
    document.getElementById('cardholderName').value = card.cardholderName;
    document.getElementById('cardExpiry').value = card.cardExpiry;
    document.getElementById('cardCVV').value = card.cvv || '';
    document.getElementById('cardType').value = card.cardType;
    document.getElementById('cardDefault').checked = card.isActive || false;
    document.getElementById('cardFormError').style.display = 'none';
    document.getElementById('cardModal').classList.add('active');
}

function deleteCard(cardId) {
    if (!confirm('Вы уверены что хотите удалить эту карту?')) return;
    
    userCards = userCards.filter(c => c.id !== cardId);
    saveUserCards();
    renderCardsTable();
}

document.getElementById('addCardBtn')?.addEventListener('click', openCardModal);

document.getElementById('cardForm')?.addEventListener('submit', function(e) {
    e.preventDefault();
    
    const cardNumber = document.getElementById('cardNumber').value.trim();
    const cardholderName = document.getElementById('cardholderName').value.trim();
    const cardExpiry = document.getElementById('cardExpiry').value.trim();
    const cardCVV = document.getElementById('cardCVV').value.trim();
    const cardType = document.getElementById('cardType').value;
    const isDefault = document.getElementById('cardDefault').checked;
    const errorEl = document.getElementById('cardFormError');
    
    // Валидация
    if (!cardNumber || !cardholderName || !cardExpiry || !cardCVV || !cardType) {
        errorEl.textContent = 'Заполните все поля';
        errorEl.style.display = 'block';
        return;
    }
    
    const cleanCardNum = cardNumber.replace(/\D/g, '');
    if (cleanCardNum.length < 13 || cleanCardNum.length > 19) {
        errorEl.textContent = 'Номер карты должен содержать от 13 до 19 цифр';
        errorEl.style.display = 'block';
        return;
    }
    
    if (!/^\d{2}\/\d{2}$/.test(cardExpiry)) {
        errorEl.textContent = 'Срок действия в формате МM/ГГ';
        errorEl.style.display = 'block';
        return;
    }
    
    if (cardCVV.length < 3 || cardCVV.length > 4) {
        errorEl.textContent = 'CVV должен содержать 3-4 цифры';
        errorEl.style.display = 'block';
        return;
    }
    
    const autoType = getCardType(cleanCardNum);
    
    if (editingCardId) {
        // Редактирование
        const card = userCards.find(c => c.id === editingCardId);
        if (card) {
            card.cardNumber = cleanCardNum;
            card.cardholderName = cardholderName;
            card.cardExpiry = cardExpiry;
            card.cvv = cardCVV;
            card.cardType = autoType || cardType;
            card.isActive = isDefault;
        }
    } else {
        // Добавление
        const newCard = {
            id: 'card_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
            cardNumber: cleanCardNum,
            cardholderName: cardholderName,
            cardExpiry: cardExpiry,
            cvv: cardCVV,
            cardType: autoType || cardType,
            isActive: isDefault || userCards.length === 0, // Первая карта активна по умолчанию
            addedDate: new Date().toISOString()
        };
        userCards.push(newCard);
    }
    
    // Если выбрана как default, остальные делают неактивными
    if (isDefault) {
        userCards.forEach(c => {
            if (c.id !== editingCardId) c.isActive = false;
        });
    }
    
    saveUserCards();
    renderCardsTable();
    closeCardModal();
});

// Форм атирование номера карты (добавляет пробелы)
document.getElementById('cardNumber')?.addEventListener('input', function() {
    let value = this.value.replace(/\D/g, '');
    let formatted = value.match(/.{1,4}/g)?.join(' ') || value;
    this.value = formatted;
});

// Форматирование срока действия (MM/YY)
document.getElementById('cardExpiry')?.addEventListener('input', function() {
    let value = this.value.replace(/\D/g, '');
    if (value.length >= 2) {
        value = value.slice(0, 2) + '/' + value.slice(2, 4);
    }
    this.value = value;
});

// Только цифры для CVV
document.getElementById('cardCVV')?.addEventListener('input', function() {
    this.value = this.value.replace(/\D/g, '');
});

// ===== ОПЛАТА АБОНЕМЕНТА С СОХРАНЁННЫМИ КАРТАМИ =====

let currentPaymentPlan = null;
let selectedCardForPayment = null;

function showPaymentModal(planName, amount, planType) {
    currentPaymentPlan = { name: planName, amount: amount, type: planType };
    selectedCardForPayment = null;
    
    // Показать информацию о плане
    document.getElementById('payPlanLabel').textContent = planName;
    document.getElementById('payAmountLabel').textContent = amount;
    document.getElementById('paySubmitAmount').textContent = amount;
    
    // Показать список сохранённых карт
    displaySavedCardsForPayment();
    
    // Показать модальное окно
    document.getElementById('paymentModal').style.display = 'flex';
    
    // Очистить форму ввода новой карты
    document.getElementById('cardPaymentForm').reset();
    document.getElementById('payFormError').style.display = 'none';
}

 function displaySavedCardsForPayment() {
     const savedCardsList = document.getElementById('savedCardsList');
     
     if (!userCards || userCards.length === 0) {
         document.getElementById('savedCardsSection').style.display = 'none';
         // Если нет сохранённых карт, показываем форму ввода новой
         document.getElementById('cardPaymentForm').style.display = 'block';
         return;
     }
     
     document.getElementById('savedCardsSection').style.display = 'block';
     
     savedCardsList.innerHTML = userCards.map(card => `
         <label class="saved-card-option" onclick="selectCardForPayment('${card.id}')">
             <input type="radio" name="selectedCard" value="${card.id}" ${!selectedCardForPayment || selectedCardForPayment === card.id ? 'checked' : ''}>
             <div class="saved-card-option-content">
                 <div class="saved-card-option-icon">${card.cardType.toUpperCase().slice(0, 2)}</div>
                 <div class="saved-card-option-info">
                     <div class="saved-card-option-number">**** **** **** ${card.cardNumber.slice(-4)}</div>
                     <div class="saved-card-option-name">${escapeHtml(card.cardholderName)}</div>
                 </div>
             </div>
         </label>
     `).join('');
 }

 function selectCardForPayment(cardId) {
     selectedCardForPayment = cardId;
     const card = userCards.find(c => c.id === cardId);
     
     if (card) {
         // Скрыть форму ввода новой карты
         document.getElementById('cardPaymentForm').style.display = 'none';
         
             // Обновить кнопку отправки
             document.getElementById('paySubmitBtn').innerHTML = 
                 `<i class="fa-img fa-img-lock"></i> Оплатить → ${document.getElementById('payAmountLabel').textContent}`;
     }
 }

 // Функция для обработки оплаты с сохранённой картой
 async function processPaymentWithSavedCard(card) {
     // Показать спиннер загрузки
     document.getElementById('paymentProcessingModal').classList.add('active');
     
     // Имитация обработки платежа
     try {
         // Симуляция задержки обработки
         await new Promise(resolve => setTimeout(resolve, 1500));
         
         // Успешный платёж
         const lastFour = String(card.cardNumber).slice(-4);
         
         // Отправить запрос на сервер
         const resp = await fetch('/api/payments', {
             method: 'POST',
             headers: { 'Content-Type': 'application/json' },
             body: JSON.stringify({
                 plan: selectedPlan,
                 cardLast4: lastFour,
                 cardHolder: card.cardholderName
             })
         });
         const data = await resp.json();
         document.getElementById('paymentProcessingModal').classList.remove('active');
         
         if (!resp.ok) {
             alert(data.error || 'Ошибка оплаты');
             return;
         }
         
         // Обновляем пользователя (если сервер вернул данные)
         if (data.user) {
             currentUser = data.user;
             setSession(currentUser);
         } else {
             // Иначе загружаем актуальные данные с сервера
             const userResp = await fetch('/api/me');
             if (userResp.ok) {
                 const userData = await userResp.json();
                 currentUser = userData.user;
                 setSession(currentUser);
             }
         }
         
         renderSubscription();
         renderPaymentHistory();
         
         // Показать чек
         const p = data.payment;
         document.getElementById('receiptDetails').innerHTML = `
             <div style="display:flex;justify-content:space-between;padding:4px 0"><span style="color:#888">Абонемент:</span><strong>${escapeHtml(PAY_PLAN_NAMES[p.plan])}</strong></div>
             <div style="display:flex;justify-content:space-between;padding:4px 0"><span style="color:#888">Сумма:</span><strong style="color:#d4af37">${formatMoney(p.amount)}</strong></div>
             <div style="display:flex;justify-content:space-between;padding:4px 0"><span style="color:#888">Карта:</span><span>•••• ${escapeHtml(p.card_last4)}</span></div>
             <div style="display:flex;justify-content:space-between;padding:4px 0"><span style="color:#888">Дата:</span><span>${formatDateTime(p.created_at)}</span></div>
             <div style="display:flex;justify-content:space-between;padding:4px 0"><span style="color:#888">Действует до:</span><strong>${formatDate(p.subscription_end)}</strong></div>
             <div style="display:flex;justify-content:space-between;padding:4px 0"><span style="color:#888">Статус:</span><span style="color:#2ecc71">✓ Оплачено</span></div>
         `;
         document.getElementById('paymentFormWrap').style.display = 'none';
         document.getElementById('paymentReceiptWrap').style.display = '';
     } catch (err) {
         document.getElementById('paymentProcessingModal').classList.remove('active');
         alert('Ошибка соединения с сервером: ' + err.message);
     }
 }

 // Кнопка оплаты - обработка клика
 document.getElementById('paySubmitBtn')?.addEventListener('click', function(e) {
     e.preventDefault();
     
     const formVisible = document.getElementById('cardPaymentForm').style.display !== 'none';
     
     // Если форма видна, отправить её
     if (formVisible) {
         document.getElementById('cardPaymentForm').dispatchEvent(new Event('submit'));
         return;
     }
     
     // Если выбрана сохранённая карта, оплатить ей
     if (selectedCardForPayment) {
         const card = userCards.find(c => c.id === selectedCardForPayment);
         if (card) {
             processPaymentWithSavedCard(card);
             return;
         }
     }
     
     // Если ничего не выбрано, показать ошибку
     alert('Выберите карту или добавьте новую');
 });

 // Кнопка для добавления новой карты при оплате
 document.getElementById('addNewCardPayBtn')?.addEventListener('click', function(e) {
     e.preventDefault();
     selectedCardForPayment = null;
     document.getElementById('cardPaymentForm').style.display = 'block';
     const amount = document.getElementById('payAmountLabel').textContent;
     document.getElementById('paySubmitBtn').innerHTML = 
         `<i class="fa-img fa-img-lock"></i> Оплатить → ${amount}`;
     // Фокус на первое поле
     setTimeout(() => document.getElementById('payCardNumber').focus(), 200);
 });

// Форматирование номера карты в форме оплаты
document.getElementById('payCardNumber')?.addEventListener('input', function() {
    let value = this.value.replace(/\D/g, '');
    let formatted = value.match(/.{1,4}/g)?.join(' ') || value;
    this.value = formatted;
});

// Форматирование срока действия в форме оплаты (MM/YY)
document.getElementById('payCardExpiry')?.addEventListener('input', function() {
    let value = this.value.replace(/\D/g, '');
    if (value.length >= 2) {
        value = value.slice(0, 2) + '/' + value.slice(2, 4);
    }
    this.value = value;
});

// Только цифры для CVV в форме оплаты
document.getElementById('payCardCVV')?.addEventListener('input', function() {
    this.value = this.value.replace(/\D/g, '');
});

// Обработка формы оплаты
document.getElementById('cardPaymentForm')?.addEventListener('submit', async function(e) {
    e.preventDefault();
    
    const errorEl = document.getElementById('payFormError');
    errorEl.style.display = 'none';
    
    try {
        if (selectedCardForPayment) {
            // Оплата с выбранной карты
            const card = userCards.find(c => c.id === selectedCardForPayment);
            if (!card) throw new Error('Карта не найдена');
            
            await processPaymentWithCard(card);
        } else {
            // Оплата с новой карты
            const cardNumber = document.getElementById('payCardNumber').value.replace(/\D/g, '');
            const cardExpiry = document.getElementById('payCardExpiry').value;
            const cardCVV = document.getElementById('payCardCVV').value;
            const cardHolder = document.getElementById('payCardHolder').value.toUpperCase();
            const saveCard = document.getElementById('paySaveCard').checked;
            
            // Валидация
            if (!cardNumber || !cardExpiry || !cardCVV || !cardHolder) {
                errorEl.textContent = 'Заполните все поля';
                errorEl.style.display = 'block';
                return;
            }
            
            if (cardNumber.length < 13 || cardNumber.length > 19) {
                errorEl.textContent = 'Номер карты должен содержать от 13 до 19 цифр';
                errorEl.style.display = 'block';
                return;
            }
            
            if (!/^\d{2}\/\d{2}$/.test(cardExpiry)) {
                errorEl.textContent = 'Срок действия в формате МM/ГГ';
                errorEl.style.display = 'block';
                return;
            }
            
            if (cardCVV.length < 3 || cardCVV.length > 4) {
                errorEl.textContent = 'CVV должен содержать 3-4 цифры';
                errorEl.style.display = 'block';
                return;
            }
            
            // Если нужно сохранить карту, добавим её в список
            if (saveCard) {
                const autoType = getCardType(cardNumber);
                const newCard = {
                    id: 'card_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
                    cardNumber: cardNumber,
                    cardholderName: cardHolder,
                    cardExpiry: cardExpiry,
                    cvv: cardCVV,
                    cardType: autoType || 'other',
                    isActive: false,
                    addedDate: new Date().toISOString()
                };
                userCards.push(newCard);
                saveUserCards();
            }
            
            // Обработать оплату
            const cardObj = {
                cardNumber: cardNumber,
                cardExpiry: cardExpiry,
                cvv: cardCVV,
                cardholderName: cardHolder,
                cardType: getCardType(cardNumber)
            };
            
            await processPaymentWithCard(cardObj);
        }
    } catch (err) {
        errorEl.textContent = err.message || 'Ошибка при обработке платежа';
        errorEl.style.display = 'block';
    }
});

async function processPaymentWithCard(card) {
    // Показать спиннер загрузки
    document.getElementById('paymentProcessingModal').style.display = 'flex';
    
    // Имитация обработки платежа (в боевом коде здесь будет API запрос)
    try {
        // Симуляция задержки обработки
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        // Успешный платёж
        const cardNumber = card.cardNumber || card.cardNumber;
        const lastFour = String(cardNumber).slice(-4);
        
        // Обновить статус абонемента (в демо это временно)
        const until = new Date();
        until.setMonth(until.getMonth() + 1);
        sessionStorage.setItem('userSubscription', JSON.stringify({
            plan: currentPaymentPlan.type,
            until: until.toISOString()
        }));
        
        // Скрыть спиннер
        document.getElementById('paymentProcessingModal').style.display = 'none';
        
        // Показать чек
        showPaymentReceipt(card, lastFour);
    } catch (err) {
        document.getElementById('paymentProcessingModal').style.display = 'none';
        throw err;
    }
}

function showPaymentReceipt(card, lastFour) {
    const formWrap = document.getElementById('paymentFormWrap');
    const receiptWrap = document.getElementById('paymentReceiptWrap');
    
    formWrap.style.display = 'none';
    receiptWrap.style.display = 'block';
    
    const receiptDetails = document.getElementById('receiptDetails');
    receiptDetails.innerHTML = `
        <div style="color:#333">
            <div style="display:flex;justify-content:space-between;padding-bottom:8px;border-bottom:1px solid #e0e0e0">
                <span>План:</span>
                <strong>${currentPaymentPlan.name}</strong>
            </div>
            <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #e0e0e0">
                <span>Сумма:</span>
                <strong>${currentPaymentPlan.amount}</strong>
            </div>
            <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #e0e0e0">
                <span>Карта:</span>
                <strong>**** **** **** ${lastFour}</strong>
            </div>
            <div style="display:flex;justify-content:space-between;padding:8px 0">
                <span>Дата:</span>
                <strong>${new Date().toLocaleDateString('ru-RU')}</strong>
            </div>
        </div>
    `;
}

// Кнопка закрытия модального окна оплаты
document.getElementById('closePaymentModal')?.addEventListener('click', function() {
    document.getElementById('paymentModal').style.display = 'none';
    resetPaymentForm();
});

document.getElementById('closeReceiptBtn')?.addEventListener('click', function() {
    document.getElementById('paymentModal').style.display = 'none';
    resetPaymentForm();
});

function resetPaymentForm() {
    selectedCardForPayment = null;
    currentPaymentPlan = null;
    const formWrap = document.getElementById('paymentFormWrap');
    const receiptWrap = document.getElementById('paymentReceiptWrap');
    formWrap.style.display = 'block';
    receiptWrap.style.display = 'none';
    document.getElementById('cardPaymentForm').style.display = 'block';
    document.getElementById('cardPaymentForm').reset();
    document.getElementById('payFormError').style.display = 'none';
}

// Запуск
if (session) {
    loadUserCards();
    initCabinet();
}

// Обработчик для кнопок оплаты абонементов
 document.querySelectorAll('.btn-select-plan').forEach(btn => {
     btn.addEventListener('click', function() {
         const plan = this.dataset.plan;
         const price = this.dataset.price;
         
         const planNames = {
             'basic': 'Базовый',
             'standard': 'Стандарт',
             'premium': 'Премиум'
         };
         
         const planLabel = planNames[plan] || plan;
         const priceLabel = price + ' сом';
         
         selectedPlan = plan;
         document.getElementById('payPlanLabel').textContent = planLabel;
         document.getElementById('payAmountLabel').textContent = priceLabel;
         document.getElementById('paySubmitAmount').textContent = priceLabel;
         
          // Очистить форму ввода новой карты
          document.getElementById('cardPaymentForm').reset();
          document.getElementById('payFormError').style.display = 'none';
          document.getElementById('cardNumberError').style.display = 'none';
          
          // Отобразить сохранённые карты или форму ввода
          displaySavedCardsForPayment();
          
          // Обновить кнопку оплаты
          document.getElementById('paySubmitBtn').innerHTML = 
              `<i class="fa-img fa-img-lock"></i> Оплатить → ${priceLabel}`;
          
          // Открыть модальное окно
          document.getElementById('paymentModal').classList.add('active');
     });
 });


