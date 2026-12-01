// ===== КАБИНЕТ ТРЕНЕРА =====

// Закрытие бургер-меню при клике по ссылке или вне навигации
(function() {
    const menuToggle = document.getElementById('menu-toggle-trainer');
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

// Защита от XSS при подстановке пользовательских данных в innerHTML
function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

const trainerSession = (() => {
    try { const r = sessionStorage.getItem('trainerSession'); return r ? JSON.parse(r) : null; } catch(e) { return null; }
})();
if (!trainerSession) window.location.href = 'Вход.html';

let trainerData = null;
const statusLabels = { active: 'Активный', completed: 'Завершён', paused: 'На паузе' };
const statusClasses = { active: 'status-active', completed: 'status-completed', paused: 'status-paused' };

document.querySelectorAll('.cabinet-nav-item').forEach(btn => {
    btn.addEventListener('click', function() {
        document.querySelectorAll('.cabinet-nav-item').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.cabinet-tab').forEach(t => t.classList.remove('active'));
        this.classList.add('active');
        document.getElementById('tab-' + this.dataset.tab).classList.add('active');
    });
});

document.getElementById('logoutBtn').addEventListener('click', async function(e) {
    e.preventDefault();
    try { await fetch('/api/logout', { method: 'POST' }); } catch (err) {}
    sessionStorage.removeItem('trainerSession');
    window.location.href = 'Гланвая.html';
});

async function loadTrainer() {
    try {
        const resp = await fetch('/api/trainer/' + trainerSession.id);
        if (!resp.ok) throw new Error();
        trainerData = await resp.json();
    } catch(e) {
        sessionStorage.removeItem('trainerSession');
        window.location.href = 'Вход.html';
        return;
    }
    render();
}

function render() {
    const t = trainerData;
    const trainees = t.trainees || [];

    document.getElementById('trainerExp').textContent = 'Опыт: ' + (t.experience || '');
    document.getElementById('welcomeName').textContent = (t.name || '').split(' ')[0];

    document.getElementById('statTotal').textContent = trainees.length;
    document.getElementById('statActive').textContent = trainees.filter(x => x.status === 'active').length;
    document.getElementById('statCompleted').textContent = trainees.filter(x => x.status === 'completed').length;
    document.getElementById('statPaused').textContent = trainees.filter(x => x.status === 'paused').length;

    document.getElementById('overviewBody').innerHTML = trainees.map(tr => {
        const pct = tr.totalTrainings ? Math.round(tr.completedTrainings / tr.totalTrainings * 100) : 0;
        return `<tr>
            <td><strong>${escapeHtml(tr.name)}</strong></td>
            <td>${escapeHtml(tr.plan)}</td>
            <td style="text-align:center">${Number(tr.trainingsPerWeek) || 0}</td>
            <td><div class="progress-bar"><div class="progress-bar-fill" style="width:${pct}%"></div></div><div class="progress-text">${Number(tr.completedTrainings) || 0}/${Number(tr.totalTrainings) || 0} (${pct}%)</div></td>
            <td><span class="status-badge ${statusClasses[tr.status] || ''}">${escapeHtml(statusLabels[tr.status] || '')}</span></td>
        </tr>`;
    }).join('');

    document.getElementById('traineesCards').innerHTML = trainees.map(tr => {
        const pct = tr.totalTrainings ? Math.round(tr.completedTrainings / tr.totalTrainings * 100) : 0;
        return `<div class="trainee-detail-card">
            <div class="trainee-detail-info">
                <h3><i class="fa-img fa-img-user" style="color:#d4af37;margin-right:8px"></i>${escapeHtml(tr.name)}</h3>
                <p><i class="fa-img fa-img-phone"></i>${escapeHtml(tr.phone)}</p>
                <p><i class="fa-img fa-img-clipboard-list"></i>План: <strong>${escapeHtml(tr.plan)}</strong></p>
                <p><i class="fa-img fa-img-calendar-week"></i>Тренировок в неделю: <strong>${Number(tr.trainingsPerWeek) || 0}</strong></p>
                <p><i class="fa-img fa-img-dumbbell"></i>Прогресс: ${Number(tr.completedTrainings) || 0}/${Number(tr.totalTrainings) || 0} (${pct}%)</p>
                <div class="progress-bar" style="max-width:250px"><div class="progress-bar-fill" style="width:${pct}%"></div></div>
                                <div class="trainee-actions" style="margin-top:14px">
                                    <select onchange="changeStatus(${Number(t.id) || 0}, ${Number(tr.id) || 0}, this.value)">
                                        <option value="active" ${tr.status==='active'?'selected':''}>Активный</option>
                                        <option value="paused" ${tr.status==='paused'?'selected':''}>На паузе</option>
                                        <option value="completed" ${tr.status==='completed'?'selected':''}>Завершён</option>
                                    </select>
                                    <div style="margin-top:8px;display:flex;gap:8px;justify-content:flex-start">
                                        <button class="btn" style="padding:6px 10px;border-radius:8px;background:#333;color:#fff;border:1px solid #222" onclick="editTrainee(${Number(t.id)||0}, ${Number(tr.id)||0})">Ред.</button>
                                        <button class="btn" style="padding:6px 10px;border-radius:8px;background:#7f1d1d;color:#fff;border:1px solid #722" onclick="deleteTrainee(${Number(t.id)||0}, ${Number(tr.id)||0})">Удал.</button>
                                    </div>
                                </div>
            </div>
            <div style="text-align:center">
                <span class="status-badge ${statusClasses[tr.status] || ''}" style="font-size:0.9rem;padding:8px 24px">${escapeHtml(statusLabels[tr.status] || '')}</span>
            </div>
        </div>`;
    }).join('');

    document.getElementById('plansContainer').innerHTML = trainees.map(tr => {
        const pct = tr.totalTrainings ? Math.round(tr.completedTrainings / tr.totalTrainings * 100) : 0;
        return `<div style="background:linear-gradient(145deg,#1a1a1a,#111);border:1px solid #222;border-radius:14px;padding:24px;margin-bottom:16px">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
                <div>
                    <h3 style="color:#fff;font-size:1.1rem;margin-bottom:6px">${escapeHtml(tr.plan)}</h3>
                    <p style="color:#888;font-size:0.85rem"><i class="fa-img fa-img-user" style="color:#d4af37;margin-right:6px"></i>${escapeHtml(tr.name)}</p>
                </div>
                <div style="text-align:right">
                    <div style="color:#d4af37;font-size:1.5rem;font-weight:900">${Number(tr.trainingsPerWeek) || 0}x</div>
                    <div style="color:#888;font-size:0.75rem;text-transform:uppercase">в неделю</div>
                </div>
            </div>
            <div style="margin-top:14px">
                <div style="display:flex;justify-content:space-between;margin-bottom:6px">
                    <span style="color:#ccc;font-size:0.85rem">Выполнено: ${Number(tr.completedTrainings) || 0} из ${Number(tr.totalTrainings) || 0}</span>
                    <span style="color:#d4af37;font-weight:700;font-size:0.85rem">${pct}%</span>
                </div>
                <div class="progress-bar"><div class="progress-bar-fill" style="width:${pct}%"></div></div>
            </div>
            <div style="margin-top:10px"><span class="status-badge ${statusClasses[tr.status] || ''}">${escapeHtml(statusLabels[tr.status] || '')}</span></div>
        </div>`;
    }).join('');

    document.getElementById('trainerName').textContent = t.name;
    document.getElementById('trainerEmail').textContent = t.email;
    document.getElementById('trainerSpec').textContent = t.specialization;
}

async function changeStatus(trainerId, traineeId, newStatus) {
    try {
        await fetch(`/api/trainer/${trainerId}/trainee/${traineeId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: newStatus })
        });
        await loadTrainer();
    } catch(e) {}
}

// Форма добавления подопечного
document.getElementById('addTraineeForm').addEventListener('submit', async function(e) {
    e.preventDefault();
    const f = e.target;
    const data = {
        name: f.name.value.trim(),
        phone: f.phone.value.trim(),
        plan: f.plan.value.trim(),
        trainingsPerWeek: Number(f.trainingsPerWeek.value) || 0,
        totalTrainings: Number(f.totalTrainings.value) || 0,
        status: f.status.value
    };
    const msgEl = document.getElementById('addTraineeMsg');
    msgEl.style.color = '#2ecc71'; msgEl.textContent = '';
    try {
        const resp = await fetch(`/api/trainer/${trainerSession.id}/trainee`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
        });
        const res = await resp.json().catch(()=>({}));
        if (resp.ok && res.success) {
            msgEl.style.color = '#2ecc71'; msgEl.textContent = 'Подопечный добавлен';
            f.reset();
            await loadTrainer();
            setTimeout(()=>{ msgEl.textContent = ''; }, 3000);
        } else {
            msgEl.style.color = '#e74c3c'; msgEl.textContent = res.error || 'Ошибка добавления';
        }
    } catch(err) {
        msgEl.style.color = '#e74c3c'; msgEl.textContent = 'Ошибка соединения';
    }
});

// Работа с модальным окном редактирования
let editingContext = {};
function openEditModal(type, id, data = {}) {
    editingContext = { type, id, data, trainerId: trainerSession.id };
    const modal = document.getElementById('editModal');
    const form = document.getElementById('editForm');
    
    document.getElementById('modalTitle').textContent = type === 'trainee' ? 'Редактирование подопечного' : 'Редактирование плана';
    
    let html = '';
    if (type === 'trainee') {
        html = `
            <div class="modal-form">
                <div>
                    <label>Имя</label>
                    <input type="text" name="name" value="${data.name || ''}" required>
                </div>
                <div>
                    <label>Телефон</label>
                    <input type="text" name="phone" value="${data.phone || ''}">
                </div>
                <div>
                    <label>План</label>
                    <input type="text" name="plan" value="${data.plan || ''}">
                </div>
                <div>
                    <label>Тренировок в неделю</label>
                    <input type="number" name="trainingsPerWeek" min="0" value="${data.trainingsPerWeek || 0}">
                </div>
                <div>
                    <label>Всего тренировок</label>
                    <input type="number" name="totalTrainings" min="0" value="${data.totalTrainings || 0}">
                </div>
                <div>
                    <label>Статус</label>
                    <select name="status">
                        <option value="active" ${data.status === 'active' ? 'selected' : ''}>Активный</option>
                        <option value="paused" ${data.status === 'paused' ? 'selected' : ''}>На паузе</option>
                        <option value="completed" ${data.status === 'completed' ? 'selected' : ''}>Завершён</option>
                    </select>
                </div>
            </div>
        `;
    } else if (type === 'plan') {
        html = `
            <div class="modal-form">
                <div>
                    <label>Название</label>
                    <input type="text" name="name" value="${data.name || ''}" required>
                </div>
                <div>
                    <label>Описание</label>
                    <textarea name="description" style="min-height:80px">${data.description || ''}</textarea>
                </div>
                <div>
                    <label>Упражнения</label>
                    <textarea name="exercises" style="min-height:100px">${data.exercises || ''}</textarea>
                </div>
                <div>
                    <label>Длительность (дни)</label>
                    <input type="number" name="duration_days" min="1" value="${data.duration_days || 30}">
                </div>
                <div>
                    <label>Сложность</label>
                    <input type="text" name="difficulty" value="${data.difficulty || ''}">
                </div>
            </div>
        `;
    }
    form.innerHTML = html;
    modal.classList.add('active');
}

function closeModal() {
    document.getElementById('editModal').classList.remove('active');
    editingContext = {};
}

async function saveModalEdit() {
    if (!editingContext.type) return;
    const form = document.getElementById('editForm');
    const data = new FormData(form);
    const body = Object.fromEntries(data);
    
    try {
        const url = editingContext.type === 'trainee'
            ? `/api/trainer/${editingContext.trainerId}/trainee/${editingContext.id}`
            : `/api/trainer/${editingContext.trainerId}/plan/${editingContext.id}`;
        
        const resp = await fetch(url, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        
        if (resp.ok) {
            closeModal();
            if (editingContext.type === 'trainee') {
                await loadTrainer();
            } else {
                await loadPlans();
            }
        } else {
            const err = await resp.json().catch(() => ({}));
            alert(err.error || 'Ошибка сохранения');
        }
    } catch(e) { alert('Ошибка соединения'); }
}

async function deleteTrainee(trainerId, traineeId) {
    if (!confirm('Удалить подопечного?')) return;
    try {
        const resp = await fetch(`/api/trainer/${trainerId}/trainee/${traineeId}`, { method: 'DELETE' });
        if (resp.ok) { await loadTrainer(); }
        else {
            const err = await resp.json().catch(() => ({}));
            alert(err.error || 'Ошибка удаления');
        }
    } catch(e) { alert('Ошибка соединения'); }
}

// Управление планами
async function loadPlans() {
    try {
        const resp = await fetch(`/api/trainer/${trainerSession.id}/plans`);
        if (!resp.ok) return;
        const plans = await resp.json();
        const container = document.getElementById('plansContainer');
        container.innerHTML = plans.map(p => `
            <div style="background:linear-gradient(145deg,#1a1a1a,#111);border:1px solid #222;border-radius:14px;padding:20px;margin-bottom:14px">
                <div style="display:flex;justify-content:space-between;align-items:start;gap:10px">
                    <div style="flex:1">
                        <h3 style="color:#fff;margin:0 0 8px">${escapeHtml(p.name)}</h3>
                        <p style="color:#888;margin:0 0 8px;font-size:0.9rem">${escapeHtml(p.description || '—')}</p>
                        <p style="color:#666;margin:0;font-size:0.85rem"><i class="fa-img fa-img-calendar-alt" style="color:#d4af37;margin-right:6px"></i>${p.duration_days} дней | Сложность: ${escapeHtml(p.difficulty || '—')}</p>
                    </div>
                    <div style="display:flex;flex-direction:column;gap:6px">
                        <button class="btn" style="padding:6px 10px;background:#333;color:#fff;border:1px solid #222;border-radius:6px;cursor:pointer;font-size:0.8rem" onclick="openEditModal('plan', ${p.id}, ${JSON.stringify(p).replace(/"/g, '&quot;')})">Ред.</button>
                        <button class="btn" style="padding:6px 10px;background:#7f1d1d;color:#fff;border:1px solid #722;border-radius:6px;cursor:pointer;font-size:0.8rem" onclick="deletePlan(${trainerSession.id}, ${p.id})">Удал.</button>
                    </div>
                </div>
                ${p.exercises ? `<p style="color:#ccc;margin:10px 0 0;padding-top:10px;border-top:1px solid #222;font-size:0.85rem;white-space:pre-line">${escapeHtml(p.exercises)}</p>` : ''}
            </div>
        `).join('');
    } catch(e) { console.error('loadPlans:', e); }
}

async function deletePlan(trainerId, planId) {
    if (!confirm('Удалить план?')) return;
    try {
        const resp = await fetch(`/api/trainer/${trainerId}/plan/${planId}`, { method: 'DELETE' });
        if (resp.ok) { await loadPlans(); }
        else {
            const err = await resp.json().catch(() => ({}));
            alert(err.error || 'Ошибка удаления');
        }
    } catch(e) { alert('Ошибка соединения'); }
}

// Форма добавления плана
document.getElementById('addPlanForm').addEventListener('submit', async function(e) {
    e.preventDefault();
    const f = e.target;
    const data = {
        name: f.name.value.trim(),
        description: f.description.value.trim(),
        exercises: f.exercises.value.trim(),
        duration_days: Number(f.duration_days.value) || 30,
        difficulty: f.difficulty.value.trim()
    };
    const msgEl = document.getElementById('addPlanMsg');
    msgEl.textContent = '';
    try {
        const resp = await fetch(`/api/trainer/${trainerSession.id}/plan`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        const res = await resp.json().catch(() => ({}));
        if (resp.ok && res.success) {
            msgEl.style.color = '#2ecc71';
            msgEl.textContent = 'План создан';
            f.reset();
            f.duration_days.value = '30';
            await loadPlans();
            setTimeout(() => { msgEl.textContent = ''; }, 3000);
        } else {
            msgEl.style.color = '#e74c3c';
            msgEl.textContent = res.error || 'Ошибка создания';
        }
    } catch(err) {
        msgEl.style.color = '#e74c3c';
        msgEl.textContent = 'Ошибка соединения';
    }
});

if (trainerSession) {
    loadTrainer();
    loadPlans();
}

