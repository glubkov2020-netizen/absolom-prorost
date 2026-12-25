(function () {
    const USER = 'admin';
    const PASS = 'obraz2025';
    const SESSION_KEY = 'obraz_admin_session';

    // Хелперы путей
    const getByPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
    const setByPath = (obj, path, val) => {
        const keys = path.split('.');
        const last = keys.pop();
        const target = keys.reduce((o, k) => {
            if (o[k] === undefined || o[k] === null) o[k] = {};
            return o[k];
        }, obj);
        target[last] = val;
    };
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const ui = `
        <button class="admin-trigger" id="adminTrigger" aria-label="Служебный вход">⚙</button>

        <div class="modal" id="loginModal" aria-hidden="true">
            <div class="modal__panel" role="dialog" aria-modal="true">
                <button class="modal__close" data-close="loginModal" aria-label="Закрыть">×</button>
                <p class="modal__eyebrow">Служебный вход</p>
                <h2 class="modal__title">Вход в админ-панель</h2>
                <form class="modal__form" id="loginForm">
                    <label class="form__label">Логин<input type="text" name="login" class="form__input" required value="admin"></label>
                    <label class="form__label">Пароль<input type="password" name="password" class="form__input" required value="obraz2025"></label>
                    <p class="modal__error" id="loginError">Неверный логин или пароль</p>
                    <button type="submit" class="btn btn--primary btn--full">Войти</button>
                </form>
            </div>
        </div>

        <div class="modal admin-split-modal" id="adminModal" aria-hidden="true">
            <div class="admin-split" role="dialog" aria-modal="true">
                <div class="admin-editor">
                    <div class="admin-editor__head">
                        <div class="admin-editor__title">
                            <span id="adminStatusBadge" class="admin-status-badge" style="display:none;">● Не сохранено</span>
                            Редактор контента
                        </div>
                        <div class="admin-editor__actions">
                            <button class="btn btn--ghost" id="adminSectionReset" style="padding:6px 10px;font-size:12px;margin-right:4px;">Сбросить секцию</button>
                            <button class="btn btn--ghost" id="adminClose" style="padding:6px 10px;font-size:12px;" title="Закрыть редактор (сессия сохранится)">✕</button>
                            <button class="btn btn--ghost" id="adminLogout" style="padding:6px 12px;font-size:12px;">Выйти</button>
                        </div>
                    </div>
                    <div class="admin-editor__body" id="adminFormContainer"></div>
                </div>
                <div class="admin-preview">
                    <div class="admin-preview__head">
                        <select id="adminPageSelect" class="form__input" style="width:auto; padding:6px 12px; font-size:13px; font-weight:600;">
                            <option value="index">Главная</option>
                            <option value="about">О себе</option>
                            <option value="journal">Журнал</option>
                            <option value="reviews">Отзывы</option>
                            <option value="documents">Документы</option>
                            <option value="requests">Заявки с сайта</option>
                        </select>
                        <div class="admin-preview__actions">
                            <button class="btn btn--ghost admin-tool-btn" id="adminPreviewToggle">Превью</button>
                            <button class="btn btn--ghost admin-tool-btn" id="adminOpenPage" title="Открыть страницу сайта в новой вкладке">Открыть сайт ↗</button>
                            <button class="btn btn--ghost admin-tool-btn" id="adminExportBtn">Экспорт</button>
                            <label class="btn btn--ghost admin-tool-btn" style="cursor:pointer; margin:0;">
                                Импорт
                                <input type="file" id="adminImportInput" accept=".json" style="display:none;">
                            </label>
                            <button class="btn btn--ghost admin-tool-btn" id="adminResetBtn">Сброс</button>
                            <button class="btn btn--primary admin-tool-btn admin-tool-btn--save" id="adminSaveBtn" title="Ctrl/⌘ + S">Сохранить всё</button>
                        </div>
                    </div>
                    <div class="admin-preview__body" id="adminPreviewContainer"></div>
                </div>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML('beforeend', ui);

    let currentPage = 'index';
    let currentSection = 'hero';
    let adminData = null;
    let hasChanges = false;
    let previewTimer = null;
    const editorScroll = {};

    const loginModal = document.getElementById('loginModal');
    const adminModal = document.getElementById('adminModal');
    const loginForm = document.getElementById('loginForm');
    const loginError = document.getElementById('loginError');
    const formContainer = document.getElementById('adminFormContainer');
    const previewContainer = document.getElementById('adminPreviewContainer');
    const pageSelect = document.getElementById('adminPageSelect');
    const statusBadge = document.getElementById('adminStatusBadge');

    const REQUESTS_KEY = 'obraz_requests_v1';

    const loadRequests = () => {
        try {
            const list = JSON.parse(localStorage.getItem(REQUESTS_KEY) || '[]');
            return Array.isArray(list) ? list : [];
        } catch (e) { return []; }
    };
    const saveRequests = (list) => {
        try { localStorage.setItem(REQUESTS_KEY, JSON.stringify(list)); } catch (e) {}
    };

    const mergeDefaults = (base, patch) => {
        if (Array.isArray(patch)) return patch;
        if (patch && typeof patch === 'object' && base && typeof base === 'object') {
            const out = Object.assign({}, base);
            Object.keys(patch).forEach(k => { out[k] = mergeDefaults(base[k], patch[k]); });
            return out;
        }
        return patch === undefined ? base : patch;
    };

    const REQUIRED_PATHS = new Set([
        'hero.title', 'hero.text', 'hero.primaryBtn', 'hero.secondaryBtn',
        'about.title', 'directions.title', 'services.title', 'process.title',
        'result.title', 'faq.title', 'contact.title', 'site.title', 'site.email',
        'aboutPage.title', 'journalPage.title', 'reviewsPage.title', 'documentsPage.title',
        'quiz.title', 'quiz.sub'
    ]);

    const isMobileAdmin = () => window.matchMedia('(max-width: 900px)').matches;

    const checkSession = () => {
        if (localStorage.getItem(SESSION_KEY) === 'true') openAdmin();
    };

    const boot = () => {
        if (!window.ObrazStore) { setTimeout(boot, 50); return; }
        adminData = JSON.parse(JSON.stringify(window.ObrazStore.load()));

        loginForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(loginForm);
            if (fd.get('login') === USER && fd.get('password') === PASS) {
                localStorage.setItem(SESSION_KEY, 'true');
                loginModal.classList.remove('is-open');
                openAdmin();
            } else {
                loginError.classList.add('is-visible');
            }
        });

        document.getElementById('adminLogout').addEventListener('click', () => {
            if (hasChanges && !confirm('У вас есть несохранённые изменения. Выйти?')) return;
            localStorage.removeItem(SESSION_KEY);
            adminModal.classList.remove('is-open');
            document.body.style.overflow = '';
        });

        document.getElementById('adminClose').addEventListener('click', () => {
            if (hasChanges && !confirm('У вас есть несохранённые изменения. Закрыть редактор без сохранения?')) return;
            adminModal.classList.remove('is-open');
            document.body.style.overflow = '';
            const preview = adminModal.querySelector('.admin-preview');
            if (preview) preview.classList.remove('is-overlay');
        });

        document.getElementById('adminTrigger').addEventListener('click', () => {
            if (localStorage.getItem(SESSION_KEY) === 'true') openAdmin();
            else loginModal.classList.add('is-open');
        });

        document.querySelectorAll('[data-close]').forEach(btn => {
            btn.addEventListener('click', () => document.getElementById(btn.dataset.close).classList.remove('is-open'));
        });

        pageSelect.addEventListener('change', (e) => {
            Object.keys(editorScroll).forEach(k => delete editorScroll[k]);
            currentPage = e.target.value;
            currentSection = currentPage === 'index' ? 'hero' : currentPage;
            updateUI();
        });

        document.getElementById('adminSaveBtn').addEventListener('click', () => {
            const empty = validateRequired();
            if (empty > 0) {
                window.ObrazToast && window.ObrazToast.show(`Заполните ${empty} поле(й)`);
                return;
            }
            window.ObrazStore.save(adminData);
            hasChanges = false;
            updateStatus();
            schedulePreview(40);
            window.ObrazToast && window.ObrazToast.show('Изменения сохранены');
        });

        document.getElementById('adminResetBtn').addEventListener('click', () => {
            if (confirm('Сбросить всё к демо-данным? Ваши изменения будут потеряны.')) {
                window.ObrazStore.reset();
                adminData = JSON.parse(JSON.stringify(window.ObrazStore.load()));
                hasChanges = false;
                updateStatus();
                updateUI();
            }
        });

        document.getElementById('adminSectionReset').addEventListener('click', () => {
            if (!confirm('Сбросить текущую секцию к демо-данным?')) return;
            const defaults = JSON.parse(JSON.stringify(window.OBRAZ_DEFAULTS));
            if (currentPage === 'index') {
                if (currentSection === 'site') adminData.site = defaults.site;
                else if (currentSection === 'marquee') adminData.marquee = defaults.marquee;
                else if (currentSection === 'audience') adminData.audience = defaults.audience;
                else if (currentSection === 'guarantees') adminData.guarantees = defaults.guarantees;
                else if (currentSection === 'reviews') adminData.reviewsPage = defaults.reviewsPage;
                else if (defaults[currentSection]) adminData[currentSection] = defaults[currentSection];
            } else if (defaults[currentPage + 'Page']) {
                adminData[currentPage + 'Page'] = defaults[currentPage + 'Page'];
            } else if (defaults[currentPage]) {
                adminData[currentPage] = defaults[currentPage];
            }
            hasChanges = true;
            updateStatus();
            updateUI();
        });

        document.getElementById('adminExportBtn').addEventListener('click', () => {
            const json = JSON.stringify(adminData, null, 2);
            const blob = new Blob([json], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            const d = new Date();
            const stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
            a.href = url;
            a.download = 'absolom-data-' + stamp + '.json';
            a.click();
            URL.revokeObjectURL(url);
            window.ObrazToast && window.ObrazToast.show('Файл экспортирован');
        });

        document.getElementById('adminImportInput').addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => {
                try {
                    const parsed = JSON.parse(ev.target.result);
                    const base = JSON.parse(JSON.stringify(window.OBRAZ_DEFAULTS || {}));
                    adminData = mergeDefaults(base, parsed);
                    hasChanges = true;
                    updateStatus();
                    updateUI();
                    window.ObrazToast && window.ObrazToast.show('Данные импортированы — проверьте и сохраните');
                } catch (err) {
                    alert('Ошибка импорта: ' + err.message);
                }
            };
            reader.readAsText(file);
            e.target.value = '';
        });

        document.getElementById('adminPreviewToggle').addEventListener('click', () => {
            const preview = adminModal.querySelector('.admin-preview');
            if (preview) preview.classList.toggle('is-overlay');
        });

        document.getElementById('adminOpenPage').addEventListener('click', () => {
            const file = currentPage === 'index' ? 'index.html' : currentPage + '.html';
            window.open(file, '_blank');
        });

        // Горячие клавиши: Ctrl/⌘+S — сохранить, Esc — закрыть
        document.addEventListener('keydown', (e) => {
            if (!adminModal.classList.contains('is-open')) return;
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
                e.preventDefault();
                document.getElementById('adminSaveBtn').click();
            } else if (e.key === 'Escape' && !document.querySelector('.modal.is-open:not(#adminModal)')) {
                // Сначала закрываем превью-оверлей на мобилке, потом админку
                const preview = adminModal.querySelector('.admin-preview');
                if (preview && preview.classList.contains('is-overlay')) {
                    preview.classList.remove('is-overlay');
                }
            }
        });

        // Защита от потери несохранённых изменений при закрытии вкладки
        window.addEventListener('beforeunload', (e) => {
            if (hasChanges) { e.preventDefault(); e.returnValue = ''; }
        });

        checkSession();
    };

    const openAdmin = () => {
        adminModal.classList.add('is-open');
        document.body.style.overflow = 'hidden';
        adminData = JSON.parse(JSON.stringify(window.ObrazStore.load()));
        hasChanges = false;
        updateStatus();
        updateUI();
    };

    const updateStatus = () => {
        const next = hasChanges ? 'inline-block' : 'none';
        if (statusBadge.style.display !== next) statusBadge.style.display = next;
    };

    const schedulePreview = (delay = 220) => {
        if (previewTimer) clearTimeout(previewTimer);
        previewTimer = setTimeout(() => {
            previewTimer = null;
            renderPreview();
        }, delay);
    };

    const updateUI = () => {
        renderEditor();
        schedulePreview();
    };

    const validateRequired = () => {
        let empty = 0;
        formContainer.querySelectorAll('[data-bind]').forEach(input => {
            const isReq = REQUIRED_PATHS.has(input.dataset.bind);
            if (!input.value.trim()) {
                input.classList.toggle('is-invalid', isReq);
                if (isReq) empty++;
            } else {
                input.classList.remove('is-invalid');
            }
        });
        return empty;
    };

    const renderEditor = () => {
        let html = '';

        if (currentPage === 'index') {
            const tabs = [
                { id: 'hero', label: 'Hero' },
                { id: 'about', label: 'О себе' },
                { id: 'directions', label: 'Направления' },
                { id: 'services', label: 'Услуги' },
                { id: 'process', label: 'Процесс' },
                { id: 'quiz', label: 'Навигатор' },
                { id: 'result', label: 'Результат' },
                { id: 'reviews', label: 'Отзывы' },
                { id: 'faq', label: 'FAQ' },
                { id: 'marquee', label: 'Бегущая строка' },
                { id: 'contact', label: 'Контакты' },
                { id: 'site', label: 'Сайт' }
            ];
            html += '<div class="admin-tabs">';
            tabs.forEach(t => {
                html += `<button class="admin-tab ${currentSection === t.id ? 'is-active' : ''}" data-section="${t.id}">${t.label}</button>`;
            });
            html += '</div>';
        }

        html += '<div class="admin-fields">';

        if (currentPage === 'index') {
            if (currentSection === 'hero') {
                html += `
                    <label class="form__label">Плашка<input type="text" class="form__input" data-bind="hero.eyebrow" value="${esc(adminData.hero.eyebrow)}"></label>
                    <label class="form__label">Заголовок<textarea class="form__input" rows="2" data-bind="hero.title">${esc(adminData.hero.title)}</textarea></label>
                    <label class="form__label">Подзаголовок<textarea class="form__input" rows="3" data-bind="hero.text">${esc(adminData.hero.text)}</textarea></label>
                    <label class="form__label">Фото (URL)<input type="text" class="form__input" data-bind="hero.photo" value="${esc(adminData.hero.photo)}"></label>
                    <label class="form__label">Описание фото (alt)<input type="text" class="form__input" data-bind="hero.photoAlt" value="${esc(adminData.hero.photoAlt || '')}"></label>
                    <label class="form__label">Кнопка 1<input type="text" class="form__input" data-bind="hero.primaryBtn" value="${esc(adminData.hero.primaryBtn)}"></label>
                    <label class="form__label">Кнопка 2<input type="text" class="form__input" data-bind="hero.secondaryBtn" value="${esc(adminData.hero.secondaryBtn)}"></label>
                    <label class="form__label">Плашка на фото<input type="text" class="form__input" data-bind="hero.cardLabel" value="${esc(adminData.hero.cardLabel)}"></label>
                    <label class="form__label">Заголовок на фото<input type="text" class="form__input" data-bind="hero.cardTitle" value="${esc(adminData.hero.cardTitle)}"></label>
                    <label class="form__label">Текст на фото<textarea class="form__input" rows="2" data-bind="hero.cardText">${esc(adminData.hero.cardText)}</textarea></label>
                    <label class="form__label">Бейджи (по одному в строке)<textarea class="form__input" rows="4" data-bind="hero.badges">${adminData.hero.badges.join('\n')}</textarea></label>
                `;
            } else if (currentSection === 'about') {
                html += `
                    <label class="form__label">Плашка<input type="text" class="form__input" data-bind="about.eyebrow" value="${esc(adminData.about.eyebrow)}"></label>
                    <label class="form__label">Заголовок<input type="text" class="form__input" data-bind="about.title" value="${esc(adminData.about.title)}"></label>
                    <label class="form__label">Абзацы (разделяйте пустой строкой)<textarea class="form__input" rows="6" data-bind="about.paragraphs">${esc(adminData.about.paragraphs.join('\n\n'))}</textarea></label>
                    ${adminData.about.stats.map((s, i) => `
                        <div class="admin-card-item">
                            <div style="display:flex; justify-content:space-between;">
                                <strong>Стат ${i+1}</strong>
                                <button class="admin-btn-del" data-del="about.stats.${i}">Удалить</button>
                            </div>
                            <label class="form__label">Число<input type="text" class="form__input" data-bind="about.stats.${i}.num" value="${esc(s.num)}"></label>
                            <label class="form__label">Подпись<input type="text" class="form__input" data-bind="about.stats.${i}.label" value="${esc(s.label)}"></label>
                        </div>
                    `).join('')}
                    <button class="btn btn--ghost" data-add="about.stats" style="width:100%;">+ Добавить стат</button>
                `;
            } else if (currentSection === 'directions') {
                adminData.directions.items.forEach((item, i) => {
                    html += `
                        <div class="admin-card-item" draggable="true" data-arr="directions.items" data-idx="${i}">
                            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                                <span class="admin-card-item__handle">☰</span>
                                <strong style="flex:1;">Карточка ${i+1}</strong>
                                <div class="admin-card-item__actions">
                                    <button data-move="up" data-arr="directions.items" data-idx="${i}" title="Вверх">↑</button>
                                    <button data-move="down" data-arr="directions.items" data-idx="${i}" title="Вниз">↓</button>
                                    <button class="admin-btn-del" data-del="directions.items.${i}">✕</button>
                                </div>
                            </div>
                            <label class="form__label">Для кого<input type="text" class="form__input" data-bind="directions.items.${i}.for" value="${esc(item.for || '')}"></label>
                            <label class="form__label">Заголовок<input type="text" class="form__input" data-bind="directions.items.${i}.title" value="${esc(item.title)}"></label>
                            <label class="form__label">Текст<textarea class="form__input" rows="2" data-bind="directions.items.${i}.text">${esc(item.text)}</textarea></label>
                            <label class="form__label">Результат<textarea class="form__input" rows="2" data-bind="directions.items.${i}.result">${esc(item.result)}</textarea></label>
                        </div>
                    `;
                });
                html += `<button class="btn btn--ghost" data-add="directions.items" data-add-template='{"for":"Для кого","title":"Новое направление","text":"Описание","result":"Результат"}' style="width:100%;">+ Добавить направление</button>`;
            } else if (currentSection === 'services') {
                adminData.services.items.forEach((item, i) => {
                    html += `
                        <div class="admin-card-item" draggable="true" data-arr="services.items" data-idx="${i}">
                            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                                <span class="admin-card-item__handle">☰</span>
                                <strong style="flex:1;">Услуга ${i+1}</strong>
                                <div class="admin-card-item__actions">
                                    <button data-move="up" data-arr="services.items" data-idx="${i}">↑</button>
                                    <button data-move="down" data-arr="services.items" data-idx="${i}">↓</button>
                                    <button class="admin-btn-del" data-del="services.items.${i}">✕</button>
                                </div>
                            </div>
                            <label class="form__label">Тег<input type="text" class="form__input" data-bind="services.items.${i}.tag" value="${esc(item.tag)}"></label>
                            <label class="form__label">Заголовок<input type="text" class="form__input" data-bind="services.items.${i}.title" value="${esc(item.title)}"></label>
                            <label class="form__label">Описание<textarea class="form__input" rows="2" data-bind="services.items.${i}.text">${esc(item.text)}</textarea></label>
                        </div>
                    `;
                });
                html += `<button class="btn btn--ghost" data-add="services.items" data-add-template='{"tag":"Тег","title":"Новая услуга","text":"Описание"}' style="width:100%;">+ Добавить услугу</button>`;
            } else if (currentSection === 'process') {
                adminData.process.steps.forEach((item, i) => {
                    html += `
                        <div class="admin-card-item" draggable="true" data-arr="process.steps" data-idx="${i}">
                            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                                <span class="admin-card-item__handle">☰</span>
                                <strong style="flex:1;">Шаг ${i+1}</strong>
                                <div class="admin-card-item__actions">
                                    <button data-move="up" data-arr="process.steps" data-idx="${i}">↑</button>
                                    <button data-move="down" data-arr="process.steps" data-idx="${i}">↓</button>
                                    <button class="admin-btn-del" data-del="process.steps.${i}">✕</button>
                                </div>
                            </div>
                            <label class="form__label">Номер<input type="text" class="form__input" data-bind="process.steps.${i}.num" value="${esc(item.num)}"></label>
                            <label class="form__label">Заголовок<input type="text" class="form__input" data-bind="process.steps.${i}.title" value="${esc(item.title)}"></label>
                            <label class="form__label">Описание<textarea class="form__input" rows="2" data-bind="process.steps.${i}.text">${esc(item.text)}</textarea></label>
                        </div>
                    `;
                });
                html += `<button class="btn btn--ghost" data-add="process.steps" data-add-template='{"num":"05","title":"Новый шаг","text":"Описание"}' style="width:100%;">+ Добавить шаг</button>`;
            } else if (currentSection === 'quiz') {
                const qz = adminData.quiz || {};
                html += `
                    <label class="form__label">Плашка<input type="text" class="form__input" data-bind="quiz.eyebrow" value="${esc(qz.eyebrow || '')}"></label>
                    <label class="form__label">Заголовок<input type="text" class="form__input" data-bind="quiz.title" value="${esc(qz.title || '')}"></label>
                    <label class="form__label">Подзаголовок<textarea class="form__input" rows="2" data-bind="quiz.sub">${esc(qz.sub || '')}</textarea></label>
                `;
                const resLabels = { kid: 'Дети 7–11', teen: 'Подростки', adult: 'Взрослые', student: 'Студенты' };
                Object.keys(resLabels).forEach(key => {
                    const r = (qz.results && qz.results[key]) || {};
                    if (!r.title) return;
                    html += `
                        <div class="admin-card-item">
                            <strong>Результат: ${resLabels[key]}</strong>
                            <label class="form__label">Бейдж<input type="text" class="form__input" data-bind="quiz.results.${key}.badge" value="${esc(r.badge || '')}"></label>
                            <label class="form__label">Заголовок<input type="text" class="form__input" data-bind="quiz.results.${key}.title" value="${esc(r.title)}"></label>
                            <label class="form__label">Текст<textarea class="form__input" rows="3" data-bind="quiz.results.${key}.text">${esc(r.text || '')}</textarea></label>
                            <label class="form__label">Кнопка<input type="text" class="form__input" data-bind="quiz.results.${key}.cta" value="${esc(r.cta || '')}"></label>
                        </div>
                    `;
                });
                (qz.questions || []).forEach((q, i) => {
                    html += `
                        <div class="admin-card-item">
                            <strong>Вопрос ${i + 1}</strong>
                            <label class="form__label">Текст вопроса<input type="text" class="form__input" data-bind="quiz.questions.${i}.q" value="${esc(q.q || '')}"></label>
                            ${(q.options || []).map((o, j) => `
                                <label class="form__label">Вариант ${j + 1}<input type="text" class="form__input" data-bind="quiz.questions.${i}.options.${j}.label" value="${esc(o.label || '')}"></label>
                                <label class="form__label">Подсказка ${j + 1}<input type="text" class="form__input" data-bind="quiz.questions.${i}.options.${j}.hint" value="${esc(o.hint || '')}"></label>
                            `).join('')}
                        </div>
                    `;
                });
            } else if (currentSection === 'result') {
                html += `
                    <label class="form__label">Заголовок<input type="text" class="form__input" data-bind="result.title" value="${esc(adminData.result.title)}"></label>
                    <label class="form__label">Текст<textarea class="form__input" rows="3" data-bind="result.text">${esc(adminData.result.text)}</textarea></label>
                    <label class="form__label">Кнопка<input type="text" class="form__input" data-bind="result.btn" value="${esc(adminData.result.btn)}"></label>
                `;
            } else if (currentSection === 'reviews') {
                adminData.reviewsPage.items.forEach((item, i) => {
                    html += `
                        <div class="admin-card-item" draggable="true" data-arr="reviewsPage.items" data-idx="${i}">
                            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                                <span class="admin-card-item__handle">☰</span>
                                <strong style="flex:1;">Отзыв ${i+1}</strong>
                                <div class="admin-card-item__actions">
                                    <button data-move="up" data-arr="reviewsPage.items" data-idx="${i}">↑</button>
                                    <button data-move="down" data-arr="reviewsPage.items" data-idx="${i}">↓</button>
                                    <button class="admin-btn-del" data-del="reviewsPage.items.${i}">✕</button>
                                </div>
                            </div>
                            <label class="form__label">Имя<input type="text" class="form__input" data-bind="reviewsPage.items.${i}.name" value="${esc(item.name)}"></label>
                            <label class="form__label">Роль<input type="text" class="form__input" data-bind="reviewsPage.items.${i}.role" value="${esc(item.role)}"></label>
                            <label class="form__label">Рейтинг (1–5)<input type="number" min="1" max="5" class="form__input" data-bind="reviewsPage.items.${i}.rating" value="${esc(item.rating)}"></label>
                            <label class="form__label">Текст<textarea class="form__input" rows="3" data-bind="reviewsPage.items.${i}.text">${esc(item.text)}</textarea></label>
                            <label class="form__label">Статус<select class="form__input" data-bind="reviewsPage.items.${i}.status">
                                <option value="published" ${item.status !== 'pending' ? 'selected' : ''}>Опубликован</option>
                                <option value="pending" ${item.status === 'pending' ? 'selected' : ''}>На модерации (скрыт с сайта)</option>
                            </select></label>
                        </div>
                    `;
                });
                html += `<button class="btn btn--ghost" data-add="reviewsPage.items" data-add-template='{"name":"Имя","role":"Роль","text":"Текст","rating":5,"status":"published"}' style="width:100%;">+ Добавить отзыв</button>`;
            } else if (currentSection === 'faq') {
                adminData.faq.items.forEach((item, i) => {
                    html += `
                        <div class="admin-card-item" draggable="true" data-arr="faq.items" data-idx="${i}">
                            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                                <span class="admin-card-item__handle">☰</span>
                                <strong style="flex:1;">Вопрос ${i+1}</strong>
                                <div class="admin-card-item__actions">
                                    <button data-move="up" data-arr="faq.items" data-idx="${i}">↑</button>
                                    <button data-move="down" data-arr="faq.items" data-idx="${i}">↓</button>
                                    <button class="admin-btn-del" data-del="faq.items.${i}">✕</button>
                                </div>
                            </div>
                            <label class="form__label">Вопрос<input type="text" class="form__input" data-bind="faq.items.${i}.q" value="${esc(item.q)}"></label>
                            <label class="form__label">Ответ<textarea class="form__input" rows="3" data-bind="faq.items.${i}.a">${esc(item.a)}</textarea></label>
                        </div>
                    `;
                });
                html += `<button class="btn btn--ghost" data-add="faq.items" data-add-template='{"q":"Новый вопрос?","a":"Ответ"}' style="width:100%;">+ Добавить вопрос</button>`;
            } else if (currentSection === 'marquee') {
                html += `
                    <label class="form__label">Фразы (по одной в строке)<textarea class="form__input" rows="10" data-bind="marquee.items">${esc((adminData.marquee && adminData.marquee.items || []).join('\n'))}</textarea></label>
                `;
            } else if (currentSection === 'contact') {
                html += `
                    <label class="form__label">Плашка<input type="text" class="form__input" data-bind="contact.eyebrow" value="${esc(adminData.contact.eyebrow)}"></label>
                    <label class="form__label">Заголовок<input type="text" class="form__input" data-bind="contact.title" value="${esc(adminData.contact.title)}"></label>
                    <label class="form__label">Текст<textarea class="form__input" rows="2" data-bind="contact.text">${esc(adminData.contact.text)}</textarea></label>
                    <label class="form__label">Примечание под контактами<textarea class="form__input" rows="2" data-bind="contact.note">${esc(adminData.contact.note || '')}</textarea></label>
                `;
            } else if (currentSection === 'site') {
                html += `
                    <label class="form__label">Название сайта<input type="text" class="form__input" data-bind="site.title" value="${esc(adminData.site.title)}"></label>
                    <label class="form__label">Telegram (URL)<input type="text" class="form__input" data-bind="site.telegram" value="${esc(adminData.site.telegram)}"></label>
                    <label class="form__label">WhatsApp (URL)<input type="text" class="form__input" data-bind="site.whatsapp" value="${esc(adminData.site.whatsapp)}"></label>
                    <label class="form__label">E-mail<input type="email" class="form__input" data-bind="site.email" value="${esc(adminData.site.email)}"></label>
                `;
            }
        } else if (currentPage === 'about') {
            html += `
                <label class="form__label">Заголовок страницы<textarea class="form__input" rows="2" data-bind="aboutPage.title">${esc(adminData.aboutPage.title)}</textarea></label>
                <label class="form__label">Подзаголовок<textarea class="form__input" rows="3" data-bind="aboutPage.text">${esc(adminData.aboutPage.text)}</textarea></label>
                <label class="form__label">Био заголовок<input type="text" class="form__input" data-bind="aboutPage.bioHeading" value="${esc(adminData.aboutPage.bioHeading)}"></label>
                <label class="form__label">Био текст<textarea class="form__input" rows="3" data-bind="aboutPage.bioText">${esc(adminData.aboutPage.bioText)}</textarea></label>
                <label class="form__label">Подход заголовок<input type="text" class="form__input" data-bind="aboutPage.approachHeading" value="${esc(adminData.aboutPage.approachHeading)}"></label>
                <label class="form__label">Подход текст<textarea class="form__input" rows="3" data-bind="aboutPage.approachText">${esc(adminData.aboutPage.approachText)}</textarea></label>
                <label class="form__label">Список (по одному в строке)<textarea class="form__input" rows="6" data-bind="aboutPage.list">${esc((adminData.aboutPage.list || []).join('\n'))}</textarea></label>
                <label class="form__label">Ценности — плашка<input type="text" class="form__input" data-bind="aboutPage.valuesEyebrow" value="${esc(adminData.aboutPage.valuesEyebrow)}"></label>
                <label class="form__label">Ценности — заголовок<input type="text" class="form__input" data-bind="aboutPage.valuesTitle" value="${esc(adminData.aboutPage.valuesTitle)}"></label>
                ${adminData.aboutPage.values.map((v, i) => `
                    <div class="admin-card-item">
                        <div style="display:flex; justify-content:space-between;">
                            <strong>Ценность ${i+1}</strong>
                            <button class="admin-btn-del" data-del="aboutPage.values.${i}">Удалить</button>
                        </div>
                        <label class="form__label">Заголовок<input type="text" class="form__input" data-bind="aboutPage.values.${i}.title" value="${esc(v.title)}"></label>
                        <label class="form__label">Текст<textarea class="form__input" rows="2" data-bind="aboutPage.values.${i}.text">${esc(v.text)}</textarea></label>
                    </div>
                `).join('')}
                <button class="btn btn--ghost" data-add="aboutPage.values" data-add-template='{"title":"Ценность","text":"Описание"}' style="width:100%;">+ Добавить ценность</button>
            `;
        } else if (currentPage === 'journal') {
            html += `<label class="form__label">Заголовок страницы<input type="text" class="form__input" data-bind="journalPage.title" value="${esc(adminData.journalPage.title)}"></label>`;
            html += `<label class="form__label">Описание<textarea class="form__input" rows="2" data-bind="journalPage.text">${esc(adminData.journalPage.text)}</textarea></label>`;
            adminData.journalPage.items.forEach((item, i) => {
                html += `
                    <div class="admin-card-item" draggable="true" data-arr="journalPage.items" data-idx="${i}">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                            <span class="admin-card-item__handle">☰</span>
                            <strong style="flex:1;">Статья ${i+1}</strong>
                            <div class="admin-card-item__actions">
                                <button data-move="up" data-arr="journalPage.items" data-idx="${i}">↑</button>
                                <button data-move="down" data-arr="journalPage.items" data-idx="${i}">↓</button>
                                <button class="admin-btn-del" data-del="journalPage.items.${i}">✕</button>
                            </div>
                        </div>
                        <label class="form__label">Заголовок<input type="text" class="form__input" data-bind="journalPage.items.${i}.title" value="${esc(item.title)}"></label>
                        <label class="form__label">Дата<input type="text" class="form__input" data-bind="journalPage.items.${i}.date" value="${esc(item.date)}"></label>
                        <label class="form__label">Краткое описание<textarea class="form__input" rows="2" data-bind="journalPage.items.${i}.excerpt">${esc(item.excerpt)}</textarea></label>
                        <label class="form__label">Полный текст<textarea class="form__input" rows="6" data-bind="journalPage.items.${i}.body">${esc(item.body || '')}</textarea></label>
                    </div>
                `;
            });
            html += `<button class="btn btn--ghost" data-add="journalPage.items" data-add-template='{"date":"Дата","title":"Новая статья","excerpt":"Описание","body":""}' style="width:100%;">+ Добавить статью</button>`;
        } else if (currentPage === 'reviews') {
            html += `<label class="form__label">Заголовок страницы<input type="text" class="form__input" data-bind="reviewsPage.title" value="${esc(adminData.reviewsPage.title)}"></label>`;
            html += `<label class="form__label">Описание<textarea class="form__input" rows="2" data-bind="reviewsPage.text">${esc(adminData.reviewsPage.text)}</textarea></label>`;
            html += `<label class="form__label">Заголовок пустого блока<input type="text" class="form__input" data-bind="reviewsPage.emptyTitle" value="${esc(adminData.reviewsPage.emptyTitle || '')}"></label>`;
            html += `<label class="form__label">Текст пустого блока<textarea class="form__input" rows="3" data-bind="reviewsPage.emptyText">${esc(adminData.reviewsPage.emptyText || '')}</textarea></label>`;
            (adminData.reviewsPage.principles || []).forEach((pr, i) => {
                html += `
                    <div class="admin-card-item">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                            <strong>Принцип ${i + 1}</strong>
                            <button class="admin-btn-del" data-del="reviewsPage.principles.${i}">Удалить</button>
                        </div>
                        <label class="form__label">Заголовок<input type="text" class="form__input" data-bind="reviewsPage.principles.${i}.title" value="${esc(pr.title)}"></label>
                        <label class="form__label">Текст<textarea class="form__input" rows="2" data-bind="reviewsPage.principles.${i}.text">${esc(pr.text)}</textarea></label>
                    </div>
                `;
            });
            html += `<button class="btn btn--ghost" data-add="reviewsPage.principles" data-add-template='{"title":"Принцип","text":"Описание"}' style="width:100%;">+ Добавить принцип</button>`;
            adminData.reviewsPage.items.forEach((item, i) => {
                const pending = item.status === 'pending';
                html += `
                    <div class="admin-card-item" draggable="true" data-arr="reviewsPage.items" data-idx="${i}">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                            <span class="admin-card-item__handle">☰</span>
                            <strong style="flex:1;">Отзыв ${i+1} ${pending ? '<span class="admin-pending-badge">на модерации</span>' : ''}</strong>
                            <div class="admin-card-item__actions">
                                <button data-move="up" data-arr="reviewsPage.items" data-idx="${i}">↑</button>
                                <button data-move="down" data-arr="reviewsPage.items" data-idx="${i}">↓</button>
                                <button class="admin-btn-del" data-del="reviewsPage.items.${i}">✕</button>
                            </div>
                        </div>
                        <label class="form__label">Имя<input type="text" class="form__input" data-bind="reviewsPage.items.${i}.name" value="${esc(item.name || '')}"></label>
                        <label class="form__label">Роль<input type="text" class="form__input" data-bind="reviewsPage.items.${i}.role" value="${esc(item.role || '')}"></label>
                        <label class="form__label">Рейтинг<input type="number" min="1" max="5" class="form__input" data-bind="reviewsPage.items.${i}.rating" value="${esc(item.rating || 5)}"></label>
                        <label class="form__label">Текст<textarea class="form__input" rows="3" data-bind="reviewsPage.items.${i}.text">${esc(item.text || '')}</textarea></label>
                        <label class="form__label">Статус<select class="form__input" data-bind="reviewsPage.items.${i}.status">
                            <option value="published" ${!pending ? 'selected' : ''}>Опубликован</option>
                            <option value="pending" ${pending ? 'selected' : ''}>На модерации (скрыт с сайта)</option>
                        </select></label>
                    </div>
                `;
            });
            html += `<button class="btn btn--ghost" data-add="reviewsPage.items" data-add-template='{"name":"Имя","role":"Роль","text":"Текст","rating":5,"status":"published"}' style="width:100%;">+ Добавить отзыв</button>`;
        } else if (currentPage === 'requests') {
            currentSection = 'requests';
            const reqs = loadRequests();
            html += `<div class="admin-note">Заявки сохраняются локально в этом браузере после отправки формы на сайте. Здесь их можно посмотреть, скопировать и удалить.</div>`;
            if (!reqs.length) {
                html += `<div class="admin-empty">Пока нет заявок. Когда посетитель отправит форму на сайте, она появится здесь.</div>`;
            } else {
                reqs.forEach((r, i) => {
                    const when = r.ts ? new Date(r.ts).toLocaleString('ru-RU') : '';
                    const roleLabel = { parent: 'Родитель', teen: 'Подросток', student: 'Студент', adult: 'Взрослый' }[r.role] || r.role || '—';
                    html += `
                        <div class="admin-card-item admin-request">
                            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                                <div>
                                    <strong>${esc(r.name || 'Без имени')}</strong>
                                    <div class="admin-request__meta">${esc(when)} · ${esc(roleLabel)}</div>
                                </div>
                                <button class="admin-btn-del" data-del-request="${i}">Удалить</button>
                            </div>
                            <div class="admin-request__contact"><strong>Контакт:</strong> ${esc(r.contact || '—')}</div>
                            ${r.message ? `<div class="admin-request__msg">${esc(r.message)}</div>` : ''}
                        </div>
                    `;
                });
                html += `<button class="btn btn--ghost" id="adminClearRequests" style="width:100%;">Очистить все заявки</button>`;
            }
        } else if (currentPage === 'documents') {
            html += `<label class="form__label">Заголовок страницы<input type="text" class="form__input" data-bind="documentsPage.title" value="${esc(adminData.documentsPage.title)}"></label>`;
            html += `<label class="form__label">Описание<textarea class="form__input" rows="2" data-bind="documentsPage.text">${esc(adminData.documentsPage.text)}</textarea></label>`;
            adminData.documentsPage.docs.forEach((item, i) => {
                html += `
                    <div class="admin-card-item" draggable="true" data-arr="documentsPage.docs" data-idx="${i}">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                            <span class="admin-card-item__handle">☰</span>
                            <strong style="flex:1;">Документ ${i+1}</strong>
                            <div class="admin-card-item__actions">
                                <button data-move="up" data-arr="documentsPage.docs" data-idx="${i}">↑</button>
                                <button data-move="down" data-arr="documentsPage.docs" data-idx="${i}">↓</button>
                                <button class="admin-btn-del" data-del="documentsPage.docs.${i}">✕</button>
                            </div>
                        </div>
                        <label class="form__label">Название<input type="text" class="form__input" data-bind="documentsPage.docs.${i}.title" value="${esc(item.title)}"></label>
                        <label class="form__label">Описание<input type="text" class="form__input" data-bind="documentsPage.docs.${i}.subtitle" value="${esc(item.subtitle)}"></label>
                        <label class="form__label">Ссылка (URL)<input type="text" class="form__input" data-bind="documentsPage.docs.${i}.file" value="${esc(item.file)}"></label>
                    </div>
                `;
            });
            html += `<button class="btn btn--ghost" data-add="documentsPage.docs" data-add-template='{"title":"Новый документ","subtitle":"Описание","file":"#"}' style="width:100%;">+ Добавить документ</button>`;
            html += `<label class="form__label">Заголовок реквизитов<input type="text" class="form__input" data-bind="documentsPage.requisitesTitle" value="${esc(adminData.documentsPage.requisitesTitle)}"></label>`;
            html += `<label class="form__label">Подзаголовок реквизитов<textarea class="form__input" rows="2" data-bind="documentsPage.requisitesSub">${esc(adminData.documentsPage.requisitesSub)}</textarea></label>`;
            adminData.documentsPage.requisites.forEach((item, i) => {
                html += `
                    <div class="admin-card-item">
                        <div style="display:flex; justify-content:space-between;">
                            <strong>Реквизит ${i+1}</strong>
                            <button class="admin-btn-del" data-del="documentsPage.requisites.${i}">Удалить</button>
                        </div>
                        <label class="form__label">Заголовок<input type="text" class="form__input" data-bind="documentsPage.requisites.${i}.title" value="${esc(item.title)}"></label>
                        <label class="form__label">Текст<input type="text" class="form__input" data-bind="documentsPage.requisites.${i}.text" value="${esc(item.text)}"></label>
                    </div>
                `;
            });
            html += `<button class="btn btn--ghost" data-add="documentsPage.requisites" data-add-template='{"title":"Название","text":"Значение"}' style="width:100%;">+ Добавить реквизит</button>`;
        }

        html += '</div>';
        formContainer.innerHTML = html;

        formContainer.querySelectorAll('.admin-tab').forEach(btn => {
            btn.addEventListener('click', () => {
                editorScroll[currentSection] = formContainer.scrollTop;
                currentSection = btn.dataset.section;
                renderEditor();
                formContainer.scrollTop = editorScroll[currentSection] || 0;
                schedulePreview(40);
            });
        });

        formContainer.querySelectorAll('[data-bind]').forEach(input => {
            input.addEventListener('input', (e) => {
                updateData(e.target.dataset.bind, e.target.value);
            });
            if (input.tagName === 'SELECT') {
                input.addEventListener('change', (e) => {
                    updateData(e.target.dataset.bind, e.target.value);
                });
            }
        });

        formContainer.querySelectorAll('.admin-btn-del').forEach(btn => {
            btn.addEventListener('click', () => removeItem(btn.dataset.del));
        });

        formContainer.querySelectorAll('[data-move]').forEach(btn => {
            btn.addEventListener('click', () => moveItem(btn.dataset.arr, Number(btn.dataset.idx), btn.dataset.move === 'up' ? -1 : 1));
        });

        formContainer.querySelectorAll('[data-add]').forEach(btn => {
            btn.addEventListener('click', () => {
                const template = btn.dataset.addTemplate ? JSON.parse(btn.dataset.addTemplate) : {};
                addItem(btn.dataset.add, template);
            });
        });

        formContainer.querySelectorAll('[data-del-request]').forEach(btn => {
            btn.addEventListener('click', () => {
                const list = loadRequests();
                list.splice(Number(btn.dataset.delRequest), 1);
                saveRequests(list);
                updateUI();
                window.ObrazToast && window.ObrazToast.show('Заявка удалена');
            });
        });

        const clearRequestsBtn = document.getElementById('adminClearRequests');
        if (clearRequestsBtn) clearRequestsBtn.addEventListener('click', () => {
            if (!confirm('Удалить все заявки?')) return;
            saveRequests([]);
            updateUI();
        });

        // Drag&drop
        formContainer.querySelectorAll('.admin-card-item[draggable="true"]').forEach(card => {
            card.addEventListener('dragstart', (e) => {
                const arr = card.dataset.arr;
                const idx = Number(card.dataset.idx);
                e.dataTransfer.setData('text/plain', JSON.stringify({ arr, idx }));
                card.classList.add('is-dragging');
            });
            card.addEventListener('dragend', () => card.classList.remove('is-dragging'));
            card.addEventListener('dragover', (e) => { e.preventDefault(); card.classList.add('is-drop-target'); });
            card.addEventListener('dragleave', () => card.classList.remove('is-drop-target'));
            card.addEventListener('drop', (e) => {
                e.preventDefault();
                card.classList.remove('is-drop-target');
                let payload;
                try { payload = JSON.parse(e.dataTransfer.getData('text/plain')); } catch (_) { return; }
                const toArr = card.dataset.arr;
                const toIdx = Number(card.dataset.idx);
                if (payload.arr !== toArr || payload.idx === toIdx) return;
                const arr = getByPath(adminData, payload.arr);
                if (!Array.isArray(arr)) return;
                const [moved] = arr.splice(payload.idx, 1);
                arr.splice(toIdx, 0, moved);
                hasChanges = true;
                updateStatus();
                updateUI();
            });
        });
    };

    const updateData = (path, value) => {
        if (path === 'about.paragraphs') {
            setByPath(adminData, 'about.paragraphs', value.split(/\n{2,}/).map(s => s.trim()).filter(Boolean));
        } else if (path === 'marquee.items') {
            setByPath(adminData, 'marquee.items', value.split('\n').map(s => s.trim()).filter(Boolean));
        } else if (path === 'hero.badges') {
            setByPath(adminData, 'hero.badges', value.split('\n').map(s => s.trim()).filter(Boolean));
        } else if (path === 'aboutPage.list') {
            setByPath(adminData, 'aboutPage.list', value.split('\n').map(s => s.trim()).filter(Boolean));
        } else {
            setByPath(adminData, path, value);
        }
        hasChanges = true;
        updateStatus();
        schedulePreview();
    };

    const removeItem = (path) => {
        if (!confirm('Удалить этот элемент?')) return;
        const keys = path.split('.');
        const idx = Number(keys.pop());
        const arr = getByPath(adminData, keys.join('.'));
        if (!Array.isArray(arr)) return;
        arr.splice(idx, 1);
        hasChanges = true;
        updateStatus();
        updateUI();
        window.ObrazToast && window.ObrazToast.show('Элемент удалён');
    };

    const addItem = (path, newItem) => {
        let arr = getByPath(adminData, path);
        if (!Array.isArray(arr)) { setByPath(adminData, path, []); arr = getByPath(adminData, path); }
        arr.push(newItem);
        hasChanges = true;
        updateStatus();
        updateUI();
        window.ObrazToast && window.ObrazToast.show('Элемент добавлен');
    };

    const moveItem = (path, idx, delta) => {
        const arr = getByPath(adminData, path);
        if (!Array.isArray(arr)) return;
        const to = idx + delta;
        if (to < 0 || to >= arr.length) return;
        const [m] = arr.splice(idx, 1);
        arr.splice(to, 0, m);
        hasChanges = true;
        updateStatus();
        updateUI();
    };

    const renderPreview = () => {
        const d = adminData;
        const stars = (n) => '★'.repeat(Math.max(1, Math.min(5, Number(n) || 5)));
        const block = (label, inner) => `<div class="pv"><span class="pv-badge">${esc(label)}</span>${inner}</div>`;
        let html = '';

        if (currentPage === 'index') {
            if (currentSection === 'hero') {
                html = block('Hero', `
                    <p class="pv-eyebrow">${esc(d.hero.eyebrow)}</p>
                    <h1 class="pv-title pv-title--xl">${d.hero.title}</h1>
                    <p class="pv-text">${esc(d.hero.text)}</p>
                    <div class="pv-row">
                        <span class="pv-chip">${esc(d.hero.primaryBtn)} →</span>
                        <span class="pv-chip pv-chip--ghost">${esc(d.hero.secondaryBtn)}</span>
                    </div>
                    <div class="pv-row pv-badges">${(d.hero.badges || []).map(b => `<span>${esc(b)}</span>`).join('')}</div>
                    <div class="pv-card pv-photo-card">
                        <span class="pv-eyebrow">${esc(d.hero.cardLabel)}</span>
                        <strong>${esc(d.hero.cardTitle)}</strong>
                        <p class="pv-card__text">${esc(d.hero.cardText)}</p>
                    </div>
                `);
            } else if (currentSection === 'about') {
                html = block('О себе', `
                    <p class="pv-eyebrow">${esc(d.about.eyebrow)}</p>
                    <h2 class="pv-title">${esc(d.about.title)}</h2>
                    ${(d.about.paragraphs || []).map(p => `<p class="pv-text">${esc(p)}</p>`).join('')}
                    <div class="pv-stats">${(d.about.stats || []).map(s => `<div class="pv-stat"><span class="pv-stat__num">${esc(s.num)}</span><span class="pv-stat__label">${esc(s.label)}</span></div>`).join('')}</div>
                `);
            } else if (currentSection === 'directions') {
                html = block('Направления', `
                    <p class="pv-eyebrow">${esc(d.directions.eyebrow || '')}</p>
                    <h2 class="pv-title">${esc(d.directions.title)}</h2>
                    <p class="pv-text">${esc(d.directions.sub || '')}</p>
                    <div class="pv-grid">${(d.directions.items || []).map(it => `<div class="pv-card"><h4 class="pv-card__title">${esc(it.title)}</h4><p class="pv-card__text">${esc(it.text)}</p><p class="pv-card__result">${esc(it.result)}</p></div>`).join('')}</div>
                `);
            } else if (currentSection === 'services') {
                html = block('Услуги', `
                    <p class="pv-eyebrow">${esc(d.services.eyebrow || '')}</p>
                    <h2 class="pv-title">${esc(d.services.title)}</h2>
                    <div class="pv-grid">${(d.services.items || []).map(it => `<div class="pv-card"><span class="pv-tag">${esc(it.tag)}</span><h4 class="pv-card__title">${esc(it.title)}</h4><p class="pv-card__text">${esc(it.text)}</p></div>`).join('')}</div>
                `);
            } else if (currentSection === 'process') {
                html = block('Процесс', `
                    <p class="pv-eyebrow">${esc(d.process.eyebrow || '')}</p>
                    <h2 class="pv-title">${esc(d.process.title)}</h2>
                    <p class="pv-text">${esc(d.process.sub || '')}</p>
                    <div class="pv-grid pv-grid--2">${(d.process.steps || []).map(s => `<div class="pv-card pv-step"><span class="pv-step__num">${esc(s.num)}</span><div><h4 class="pv-card__title">${esc(s.title)}</h4><p class="pv-card__text">${esc(s.text)}</p></div></div>`).join('')}</div>
                `);
            } else if (currentSection === 'quiz') {
                html = block('Навигатор', `
                    <p class="pv-eyebrow">${esc(d.quiz.eyebrow || '')}</p>
                    <h2 class="pv-title">${esc(d.quiz.title || '')}</h2>
                    <p class="pv-text">${esc(d.quiz.sub || '')}</p>
                    ${(d.quiz.questions || []).map((q, i) => `<div class="pv-review"><strong>${i + 1}. ${esc(q.q)}</strong><div class="pv-muted">${esc((q.options || []).map(o => o.label).join(' · '))}</div></div>`).join('')}
                    ${Object.keys(d.quiz.results || {}).map(k => {
                        const r = d.quiz.results[k];
                        return `<div class="pv-review"><span class="pv-tag">${esc(r.badge || '')}</span><h4 class="pv-card__title">${esc(r.title)}</h4><p class="pv-card__text">${esc(r.text)}</p></div>`;
                    }).join('')}
                `);
            } else if (currentSection === 'result') {
                html = block('Результат', `
                    <div class="pv-banner">
                        <h2 class="pv-title pv-title--light">${esc(d.result.title)}</h2>
                        <p class="pv-text pv-text--light">${esc(d.result.text)}</p>
                        <span class="pv-chip">${esc(d.result.btn)} →</span>
                    </div>
                `);
            } else if (currentSection === 'reviews') {
                const published = (d.reviewsPage.items || []).filter(it => !it.status || it.status === 'published');
                html = block('Отзывы', `
                    <h2 class="pv-title">${esc(d.reviewsPage.title)}</h2>
                    ${published.length
                        ? published.slice(0, 3).map(it => `<div class="pv-review"><p class="pv-stars">${stars(it.rating)}</p><p class="pv-card__text">${esc(it.text)}</p><strong>${esc(it.name)}</strong><div class="pv-muted">${esc(it.role)}</div></div>`).join('')
                        : `<p class="pv-muted">${esc(d.reviewsPage.emptyTitle || 'Отзывов пока нет')}</p>`}
                `);
            } else if (currentSection === 'faq') {
                html = block('FAQ', `
                    <p class="pv-eyebrow">${esc(d.faq.eyebrow || '')}</p>
                    <h2 class="pv-title">${esc(d.faq.title)}</h2>
                    ${(d.faq.items || []).map(it => `<div class="pv-review"><strong>${esc(it.q)}</strong><p class="pv-card__text">${esc(it.a)}</p></div>`).join('')}
                `);
            } else if (currentSection === 'marquee') {
                html = block('Бегущая строка', `
                    <div class="pv-marquee">${(d.marquee?.items || []).map(t => `<span>${esc(t)}</span>`).join('')}</div>
                `);
            } else if (currentSection === 'contact') {
                html = block('Контакты', `
                    <p class="pv-eyebrow">${esc(d.contact.eyebrow)}</p>
                    <h2 class="pv-title">${esc(d.contact.title)}</h2>
                    <p class="pv-text">${esc(d.contact.text)}</p>
                    ${d.contact.note ? `<p class="pv-muted">${esc(d.contact.note)}</p>` : ''}
                `);
            } else if (currentSection === 'site') {
                html = block('Сайт', `
                    <h2 class="pv-title">${esc(d.site.title)}</h2>
                    <div class="pv-review"><strong>Telegram</strong><div class="pv-muted">${esc(d.site.telegram)}</div></div>
                    <div class="pv-review"><strong>WhatsApp</strong><div class="pv-muted">${esc(d.site.whatsapp)}</div></div>
                    <div class="pv-review"><strong>E-mail</strong><div class="pv-muted">${esc(d.site.email)}</div></div>
                `);
            }
        } else if (currentPage === 'about') {
            html = block('О себе', `
                <h2 class="pv-title">${esc(d.aboutPage.title)}</h2>
                <p class="pv-text">${esc(d.aboutPage.text)}</p>
                <h3 class="pv-h3">${esc(d.aboutPage.bioHeading)}</h3>
                <p class="pv-text">${esc(d.aboutPage.bioText)}</p>
                <h3 class="pv-h3">${esc(d.aboutPage.approachHeading)}</h3>
                <p class="pv-text">${esc(d.aboutPage.approachText)}</p>
                <ul class="pv-list">${(d.aboutPage.list || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
                <h3 class="pv-h3">${esc(d.aboutPage.valuesTitle || '')}</h3>
                <div class="pv-grid">${(d.aboutPage.values || []).map(v => `<div class="pv-card"><h4 class="pv-card__title">${esc(v.title)}</h4><p class="pv-card__text">${esc(v.text)}</p></div>`).join('')}</div>
            `);
        } else if (currentPage === 'journal') {
            html = block('Журнал', `
                <h2 class="pv-title">${esc(d.journalPage.title)}</h2>
                <p class="pv-text">${esc(d.journalPage.text || '')}</p>
                ${(d.journalPage.items || []).map(it => `<div class="pv-review"><span class="pv-tag">${esc(it.date)}</span><h4 class="pv-card__title">${esc(it.title)}</h4><p class="pv-card__text">${esc(it.excerpt)}</p></div>`).join('')}
            `);
        } else if (currentPage === 'reviews') {
            const published = (d.reviewsPage.items || []).filter(it => !it.status || it.status === 'published');
            const pendingCount = (d.reviewsPage.items || []).length - published.length;
            html = block('Отзывы', `
                <h2 class="pv-title">${esc(d.reviewsPage.title)}</h2>
                <p class="pv-text">${esc(d.reviewsPage.text || '')}</p>
                ${published.length
                    ? published.map(it => `<div class="pv-review"><h4 class="pv-card__title">${esc(it.name)}</h4><p class="pv-stars">${stars(it.rating)}</p><div class="pv-muted">${esc(it.role)}</div><p class="pv-card__text">${esc(it.text)}</p></div>`).join('')
                    : `<p class="pv-muted">${esc(d.reviewsPage.emptyTitle || 'Отзывов пока нет')}</p>`}
                ${(d.reviewsPage.principles || []).map(pr => `<div class="pv-review"><strong>${esc(pr.title)}</strong><p class="pv-card__text">${esc(pr.text)}</p></div>`).join('')}
                ${pendingCount ? `<p class="pv-muted">На модерации: ${pendingCount}</p>` : ''}
            `);
        } else if (currentPage === 'requests') {
            const reqs = loadRequests();
            html = block('Заявки с сайта', reqs.length
                ? reqs.map(r => {
                    const when = r.ts ? new Date(r.ts).toLocaleString('ru-RU') : '';
                    return `<div class="pv-review"><strong>${esc(r.name || 'Без имени')}</strong><div class="pv-muted">${esc(when)} · ${esc(r.role || '')}</div><p class="pv-card__text">${esc(r.contact || '')}</p>${r.message ? `<p class="pv-card__text">${esc(r.message)}</p>` : ''}</div>`;
                }).join('')
                : '<p class="pv-muted">Пока нет заявок.</p>');
        } else if (currentPage === 'documents') {
            html = block('Документы', `
                <h2 class="pv-title">${esc(d.documentsPage.title)}</h2>
                <p class="pv-text">${esc(d.documentsPage.text || '')}</p>
                ${(d.documentsPage.docs || []).map(it => `<div class="pv-docrow"><span>${esc(it.title)}</span><span class="pv-muted">Открыть</span></div>`).join('')}
                <h3 class="pv-h3">${esc(d.documentsPage.requisitesTitle)}</h3>
                <p class="pv-muted">${esc(d.documentsPage.requisitesSub)}</p>
                ${(d.documentsPage.requisites || []).map(r => `<div class="pv-docrow"><strong>${esc(r.title)}</strong><span>${esc(r.text)}</span></div>`).join('')}
            `);
        }

        previewContainer.innerHTML = `<div class="preview-page">${html}</div>`;
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();