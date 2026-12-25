(function () {
    // Важно: внутри iframe (живое превью) и на страницах ?preview=1 админка не запускается.
    // Иначе при активной сессии она открывалась бы вложенно внутри собственного предпросмотра.
    if (window.self !== window.top || new URLSearchParams(location.search).has('preview')) return;

    const USER = 'admin';
    const PASS = 'obraz2025';
    const SESSION_KEY = 'obraz_admin_session';
    const DRAFT_KEY = 'obraz_admin_draft_v3';
    const PUB_CFG_KEY = 'obraz_publish_config_v1';
    const LEGACY_MIGRATED = 'obraz_legacy_migrated_v1';
    const LEGACY_KEY = 'obraz_data_v2';
    const DEFAULT_PUB = { owner: 'glubkov2020-netizen', repo: 'absolom-prorost', branch: 'main', path: 'data.json', token: '' };
    const SITE_URL = 'https://glubkov2020-netizen.github.io/absolom-prorost/';

    const clone = (v) => JSON.parse(JSON.stringify(v));
    const stripMeta = (d) => {
        if (!d || typeof d !== 'object' || Array.isArray(d)) return d;
        const out = Object.assign({}, d);
        delete out._meta;
        delete out._note;
        return out;
    };
    const readDraft = () => {
        try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (e) { return null; }
    };
    const removeDraft = () => { try { localStorage.removeItem(DRAFT_KEY); } catch (e) {} };
    const readPubConfig = () => {
        try { return Object.assign({}, DEFAULT_PUB, JSON.parse(localStorage.getItem(PUB_CFG_KEY) || '{}')); }
        catch (e) { return Object.assign({}, DEFAULT_PUB); }
    };
    const writePubConfig = (cfg) => {
        try { localStorage.setItem(PUB_CFG_KEY, JSON.stringify(cfg)); } catch (e) {}
    };
    const b64Utf8 = (str) => {
        const bytes = new TextEncoder().encode(str);
        let bin = '';
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
            bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
        }
        return btoa(bin);
    };
    const fmtDate = (iso) => {
        if (!iso) return '';
        try { return new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
        catch (e) { return String(iso); }
    };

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
            <div class="admin-split" role="dialog" aria-modal="true" aria-label="Админ-панель">
                <header class="admin-topbar">
                    <div class="admin-topbar__brand">
                        <span class="admin-topbar__logo" aria-hidden="true">⚙</span>
                        <span class="admin-topbar__name">Админка</span>
                        <span id="adminStatusBadge" class="admin-status-badge" style="display:none;">● Не опубликовано</span>
                    </div>
                    <label class="admin-topbar__page">
                        <span>Страница</span>
                        <select id="adminPageSelect" class="form__input">
                            <option value="overview">Обзор</option>
                            <option value="index">Главная</option>
                            <option value="about">О себе</option>
                            <option value="journal">Журнал</option>
                            <option value="reviews">Отзывы</option>
                            <option value="documents">Документы</option>
                            <option value="requests">Заявки с сайта</option>
                            <option value="settings">Публикация и настройки</option>
                        </select>
                    </label>
                    <div class="admin-topbar__status" id="adminStatusText">Редактор контента</div>
                    <div class="admin-topbar__actions">
                        <button class="btn btn--ghost admin-icon-btn" id="adminUndoBtn" title="Отменить (Ctrl+Z)" aria-label="Отменить" disabled>↶</button>
                        <button class="btn btn--ghost admin-icon-btn" id="adminRedoBtn" title="Вернуть (Ctrl+Shift+Z)" aria-label="Вернуть" disabled>↷</button>
                        <button class="btn btn--ghost admin-tool-btn" id="adminSaveBtn" title="Сохранить черновик в этом браузере (Ctrl/⌘ + S)">Сохранить черновик</button>
                        <button class="btn btn--primary admin-tool-btn admin-tool-btn--save" id="adminPublishBtn" title="Опубликовать изменения для всех посетителей">Опубликовать на сайте</button>
                        <button class="btn btn--ghost admin-icon-btn" id="adminClose" title="Закрыть админку (правки останутся в черновике)" aria-label="Закрыть">✕</button>
                        <button class="btn btn--ghost admin-tool-btn" id="adminLogout">Выйти</button>
                    </div>
                </header>
                <div class="admin-workspace">
                    <div class="admin-editor">
                        <div class="admin-editor__head">
                            <div class="admin-editor__title">Редактор</div>
                            <div class="admin-editor__actions">
                                <button class="btn btn--ghost admin-tool-btn" id="adminSectionReset" title="Вернуть текущую секцию к базовым данным">Сбросить секцию</button>
                            </div>
                        </div>
                        <div class="admin-search-row" id="adminSearchRow">
                            <input type="search" id="adminSearch" class="form__input" placeholder="Поиск по полям…" autocomplete="off">
                            <span id="adminSearchInfo" class="admin-search-info"></span>
                            <button type="button" class="btn btn--ghost admin-icon-btn" id="adminSearchClear" title="Очистить поиск" style="display:none;">×</button>
                        </div>
                        <div class="admin-editor__body" id="adminFormContainer"></div>
                    </div>
                    <div class="admin-preview">
                        <div class="admin-preview__head">
                            <div class="admin-preview__title">Предпросмотр</div>
                            <div class="admin-preview__actions">
                                <button class="btn btn--ghost admin-tool-btn" id="adminPreviewToggle">Превью</button>
                                <button class="btn btn--ghost admin-tool-btn" id="adminLivePreviewBtn" title="Показать настоящую страницу сайта с вашими правками">Живой сайт</button>
                                <button class="btn btn--ghost admin-tool-btn" id="adminOpenPage" title="Открыть страницу сайта в новой вкладке">Открыть страницу ↗</button>
                            </div>
                        </div>
                        <div class="admin-preview__body" id="adminPreviewContainer"></div>
                    </div>
                </div>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML('beforeend', ui);

    let currentPage = 'overview';
    let currentSection = 'overview';
    let adminData = null;
    let publishedBaseline = '';     // JSON опубликованных данных (без _meta)
    let hasChanges = false;
    let previewTimer = null;
    let draftTimer = null;
    let draftSavedAt = null;
    const editorScroll = {};
    const undoStack = [];
    const redoStack = [];
    let lastHistoryKey = '';
    let lastHistoryAt = 0;
    let livePreviewOn = false;
    let liveFrame = null;
    let publishing = false;
    let requestQuery = '';
    let requestFilter = 'all';

    const loginModal = document.getElementById('loginModal');
    const adminModal = document.getElementById('adminModal');
    const loginForm = document.getElementById('loginForm');
    const loginError = document.getElementById('loginError');
    const formContainer = document.getElementById('adminFormContainer');
    const previewContainer = document.getElementById('adminPreviewContainer');
    const pageSelect = document.getElementById('adminPageSelect');
    const statusBadge = document.getElementById('adminStatusBadge');
    const statusText = document.getElementById('adminStatusText');
    const searchRow = document.getElementById('adminSearchRow');
    const searchInput = document.getElementById('adminSearch');
    const searchInfo = document.getElementById('adminSearchInfo');
    const searchClear = document.getElementById('adminSearchClear');
    const undoBtn = document.getElementById('adminUndoBtn');
    const redoBtn = document.getElementById('adminRedoBtn');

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

    const defaultsSnapshot = () => clone(window.OBRAZ_DEFAULTS || {});

    const dirtyNow = () => JSON.stringify(stripMeta(adminData || {})) !== publishedBaseline;

    const updateHistoryButtons = () => {
        if (undoBtn) undoBtn.disabled = undoStack.length === 0;
        if (redoBtn) redoBtn.disabled = redoStack.length === 0;
    };

    const pushHistory = (path) => {
        if (!adminData) return;
        const now = Date.now();
        const key = String(path || '');
        // Группируем быстрый ввод в одном поле в один шаг отмены
        if (key && key === lastHistoryKey && now - lastHistoryAt < 900) {
            lastHistoryAt = now;
            return;
        }
        lastHistoryKey = key;
        lastHistoryAt = now;
        const snap = JSON.stringify(stripMeta(adminData));
        if (undoStack.length && undoStack[undoStack.length - 1] === snap) return;
        undoStack.push(snap);
        if (undoStack.length > 80) undoStack.shift();
        redoStack.length = 0;
        updateHistoryButtons();
    };

    const applySnapshot = (snap) => {
        adminData = JSON.parse(snap);
        hasChanges = dirtyNow();
        updateStatus();
        renderEditor();
        schedulePreview(40);
        scheduleDraftSave();
    };

    const doUndo = () => {
        if (!undoStack.length) return;
        const currentSnap = JSON.stringify(stripMeta(adminData));
        const prev = undoStack.pop();
        redoStack.push(currentSnap);
        lastHistoryKey = '';
        applySnapshot(prev);
        updateHistoryButtons();
        window.ObrazToast && window.ObrazToast.show('Действие отменено');
    };

    const doRedo = () => {
        if (!redoStack.length) return;
        const currentSnap = JSON.stringify(stripMeta(adminData));
        const next = redoStack.pop();
        undoStack.push(currentSnap);
        lastHistoryKey = '';
        applySnapshot(next);
        updateHistoryButtons();
        window.ObrazToast && window.ObrazToast.show('Действие возвращено');
    };

    const applyFieldFilter = () => {
        if (!formContainer) return;
        const q = (searchInput && searchInput.value || '').trim().toLowerCase();
        if (searchClear) searchClear.style.display = q ? '' : 'none';
        const fields = formContainer.querySelectorAll('.admin-fields > .form__label, .admin-fields > .admin-card-item');
        if (!fields.length) {
            if (searchInfo) searchInfo.textContent = '';
            return;
        }
        let shown = 0;
        fields.forEach((el) => {
            const inputText = Array.from(el.querySelectorAll('input, textarea, select'))
                .map(i => i.type === 'checkbox' ? '' : i.value).join(' ');
            const hay = (el.textContent + ' ' + inputText).toLowerCase();
            const match = !q || hay.includes(q);
            el.style.display = match ? '' : 'none';
            if (match) shown++;
        });
        if (searchInfo) searchInfo.textContent = q ? (shown + ' из ' + fields.length) : '';
    };

    const scheduleDraftSave = () => {
        if (draftTimer) clearTimeout(draftTimer);
        draftTimer = setTimeout(() => {
            draftTimer = null;
            if (!adminData) return;
            if (dirtyNow()) {
                draftSavedAt = Date.now();
                try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ data: stripMeta(adminData), savedAt: draftSavedAt })); } catch (e) {}
            } else {
                removeDraft();
                draftSavedAt = null;
            }
            updateStatus();
        }, 350);
    };

    const saveDraftNow = () => {
        if (draftTimer) { clearTimeout(draftTimer); draftTimer = null; }
        if (!adminData) return;
        if (dirtyNow()) {
            draftSavedAt = Date.now();
            try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ data: stripMeta(adminData), savedAt: draftSavedAt })); } catch (e) {}
            window.ObrazToast && window.ObrazToast.show('Черновик сохранён в этом браузере');
        } else {
            removeDraft();
            draftSavedAt = null;
            window.ObrazToast && window.ObrazToast.show('Изменений нет — черновик пуст');
        }
        updateStatus();
    };

    const checkSession = () => {
        if (localStorage.getItem(SESSION_KEY) === 'true') openAdmin();
    };

    const PAGE_FILES = { index: 'index.html', about: 'about.html', journal: 'journal.html', reviews: 'reviews.html', documents: 'documents.html' };
    const PUB_STATUS_ID = 'pubStatus';

    const setPubStatus = (msg, type) => {
        const el = document.getElementById(PUB_STATUS_ID);
        if (!el) return;
        el.textContent = msg || '';
        el.className = 'admin-pub-status' + (type ? ' is-' + type : '');
    };

    const buildPublishPayload = () => Object.assign({}, stripMeta(adminData), {
        _meta: {
            version: Date.now(),
            updatedAt: new Date().toISOString(),
            publishedBy: 'admin'
        }
    });

    const downloadDataJson = () => {
        const payload = buildPublishPayload();
        const json = JSON.stringify(payload, null, 2) + '\n';
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'data.json';
        a.click();
        URL.revokeObjectURL(url);
        window.ObrazToast && window.ObrazToast.show('data.json скачан — загрузите его в репозиторий вместо старого');
    };

    const githubHeaders = (token) => ({
        'Authorization': 'Bearer ' + token,
        'Accept': 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28'
    });

    const githubContentsUrl = (cfg) => {
        const path = String(cfg.path || 'data.json').split('/').filter(Boolean).map(encodeURIComponent).join('/');
        return 'https://api.github.com/repos/' + encodeURIComponent(cfg.owner) + '/' + encodeURIComponent(cfg.repo) + '/contents/' + path;
    };

    const errorMessageFor = (status, body) => {
        if (status === 401) return 'GitHub: токен не принят (проверьте, что он скопирован полностью и не истёк)';
        if (status === 403) return 'GitHub: у токена нет прав на запись (нужно Contents: Read and write)';
        if (status === 404) return 'GitHub: репозиторий, ветка или файл не найдены — проверьте настройки';
        if (status === 409 || status === 422) return 'GitHub: конфликт версий — обновите данные и повторите';
        return 'GitHub API: ошибка ' + status + (body && body.message ? ' — ' + body.message : '');
    };

    const publishNow = async () => {
        if (publishing) return false;
        readSettingsForm();
        const cfg = readPubConfig();
        const token = String(cfg.token || '').trim();
        if (!token) {
            window.ObrazToast && window.ObrazToast.show('Сначала укажите GitHub-токен в разделе «Публикация и настройки»');
            pageSelect.value = 'settings';
            currentPage = 'settings';
            currentSection = 'settings';
            updateUI();
            return false;
        }
        const problems = validateRequired();
        if (problems > 0) return false;
        if (!dirtyNow()) {
            if (!confirm('Вы не вносили новых изменений. Всё равно переопубликовать текущую версию data.json?')) return false;
        } else if (!confirm('Опубликовать изменения на сайте? Файл data.json обновится в GitHub, и через 1–2 минуты новую версию увидят все посетители.')) {
            return false;
        }

        const payload = buildPublishPayload();
        const text = JSON.stringify(payload, null, 2) + '\n';
        const headers = githubHeaders(token);
        const base = githubContentsUrl(cfg);

        publishing = true;
        const btn = document.getElementById('adminPublishBtn');
        const oldLabel = btn ? btn.innerHTML : '';
        if (btn) { btn.disabled = true; btn.innerHTML = 'Публикую…'; }
        setPubStatus('Публикую изменения на GitHub…', '');

        try {
            let sha = null;
            const getRes = await fetch(base + '?ref=' + encodeURIComponent(cfg.branch), { headers });
            if (getRes.status === 404) {
                sha = null;
            } else if (!getRes.ok) {
                const body = await getRes.json().catch(() => ({}));
                throw new Error(errorMessageFor(getRes.status, body));
            } else {
                const info = await getRes.json();
                sha = info.sha || null;
                if (sha && cfg.lastSha && cfg.lastSha !== sha) {
                    setPubStatus('На GitHub уже есть более свежий data.json — запрашиваю подтверждение…', '');
                    const ok = confirm('В репозитории уже есть более свежая версия data.json. Перезаписать её вашими изменениями?');
                    if (!ok) throw new Error('Публикация отменена');
                }
            }

            const body = {
                message: 'Обновление контента сайта из админки (' + new Date().toLocaleString('ru-RU') + ')',
                content: b64Utf8(text),
                branch: cfg.branch
            };
            if (sha) body.sha = sha;

            const putRes = await fetch(base, {
                method: 'PUT',
                headers: Object.assign({ 'Content-Type': 'application/json' }, headers),
                body: JSON.stringify(body)
            });
            if (!putRes.ok) {
                const err = await putRes.json().catch(() => ({}));
                throw new Error(errorMessageFor(putRes.status, err));
            }
            const putJson = await putRes.json();
            const newSha = (putJson.content && putJson.content.sha) || sha || '';
            const commitSha = putJson.commit && putJson.commit.sha ? putJson.commit.sha.slice(0, 7) : '';

            cfg.lastSha = newSha;
            cfg.lastCommit = commitSha;
            cfg.lastPublishedAt = payload._meta.updatedAt;
            writePubConfig(cfg);

            // Применяем локально: теперь это новая опубликованная версия
            if (window.ObrazStore.setPublished) window.ObrazStore.setPublished(payload);
            else window.ObrazStore.save(payload);
            adminData = stripMeta(clone(payload));
            publishedBaseline = JSON.stringify(stripMeta(adminData));
            hasChanges = false;
            draftSavedAt = null;
            removeDraft();
            undoStack.length = 0;
            redoStack.length = 0;
            updateHistoryButtons();
            updateStatus();
            updateUI();
            setPubStatus('Опубликовано ' + fmtDate(payload._meta.updatedAt) + (commitSha ? ' · коммит ' + commitSha : '') + '. Изменения увидят все посетители через ~1–2 минуты.', 'ok');
            window.ObrazToast && window.ObrazToast.show('Опубликовано на сайте!');
            return true;
        } catch (err) {
            const msg = err && err.message ? err.message : String(err);
            setPubStatus(msg, 'error');
            window.ObrazToast && window.ObrazToast.show(msg);
            return false;
        } finally {
            publishing = false;
            if (btn) { btn.disabled = false; btn.innerHTML = oldLabel || 'Опубликовать'; }
        }
    };

    const checkGithubAccess = async () => {
        const cfg = readPubConfig();
        const token = String(cfg.token || '').trim();
        if (!token) { setPubStatus('Сначала вставьте GitHub-токен.', 'error'); return; }
        setPubStatus('Проверяю доступ…', '');
        try {
            const res = await fetch(githubContentsUrl(cfg) + '?ref=' + encodeURIComponent(cfg.branch), { headers: githubHeaders(token) });
            if (res.status === 404) {
                const r2 = await fetch('https://api.github.com/repos/' + encodeURIComponent(cfg.owner) + '/' + encodeURIComponent(cfg.repo), { headers: githubHeaders(token) });
                if (r2.ok) setPubStatus('Доступ к репозиторию есть. Файл data.json можно создать первой публикацией.', 'ok');
                else setPubStatus(errorMessageFor(r2.status, await r2.json().catch(() => ({}))), 'error');
                return;
            }
            const body = await res.json().catch(() => ({}));
            if (!res.ok) { setPubStatus(errorMessageFor(res.status, body), 'error'); return; }
            const cfgUpd = readPubConfig();
            cfgUpd.lastSha = body.sha || '';
            writePubConfig(cfgUpd);
            setPubStatus('Доступ есть. Файл в репозитории: ' + (body.sha ? body.sha.slice(0, 12) : '') + ', размер ' + (body.size || 0) + ' байт.', 'ok');
        } catch (err) {
            setPubStatus('Сеть недоступна: ' + err.message, 'error');
        }
    };

    const readSettingsForm = () => {
        const cfg = readPubConfig();
        const get = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : null; };
        const vOwner = get('pubOwner'); if (vOwner !== null) cfg.owner = vOwner || cfg.owner;
        const vRepo = get('pubRepo'); if (vRepo !== null) cfg.repo = vRepo || cfg.repo;
        const vBranch = get('pubBranch'); if (vBranch !== null) cfg.branch = vBranch || cfg.branch;
        const vPath = get('pubPath'); if (vPath !== null) cfg.path = vPath || 'data.json';
        const vToken = get('pubToken'); if (vToken !== null) cfg.token = vToken;
        writePubConfig(cfg);
        return cfg;
    };

    const renderNotFoundPage = () => {
        pageSelect.value = 'overview';
        currentPage = 'overview';
        currentSection = 'overview';
        updateUI();
    };

    const applyPublishedState = (data, meta) => {
        adminData = stripMeta(clone(data));
        publishedBaseline = JSON.stringify(stripMeta(adminData));
        hasChanges = false;
        draftSavedAt = null;
        undoStack.length = 0;
        redoStack.length = 0;
        lastHistoryKey = '';
        updateHistoryButtons();
        updateStatus();
    };

    const loadInitialAdminData = () => {
        const published = stripMeta(clone(window.ObrazStore.load()));
        publishedBaseline = JSON.stringify(published);
        let data = clone(published);

        // Миграция старых личных правок из прежней версии админки (obraz_data_v2)
        try {
            if (!localStorage.getItem(LEGACY_MIGRATED)) {
                localStorage.setItem(LEGACY_MIGRATED, '1');
                const legacyRaw = localStorage.getItem(LEGACY_KEY);
                if (legacyRaw && !localStorage.getItem(DRAFT_KEY)) {
                    const legacy = mergeDefaults(defaultsSnapshot(), JSON.parse(legacyRaw));
                    if (JSON.stringify(stripMeta(legacy)) !== publishedBaseline) {
                        localStorage.setItem(DRAFT_KEY, JSON.stringify({ data: stripMeta(legacy), savedAt: Date.now(), migrated: true }));
                    }
                }
            }
        } catch (e) {}

        const draft = readDraft();
        let restored = false;
        if (draft && draft.data) {
            const draftData = mergeDefaults(defaultsSnapshot(), draft.data);
            if (JSON.stringify(stripMeta(draftData)) !== publishedBaseline) {
                data = stripMeta(draftData);
                restored = true;
                draftSavedAt = draft.savedAt || Date.now();
            } else {
                removeDraft();
            }
        }
        return { data, restored };
    };

    const boot = () => {
        if (!window.ObrazStore) { setTimeout(boot, 50); return; }
        adminData = stripMeta(clone(window.ObrazStore.load()));
        publishedBaseline = JSON.stringify(stripMeta(adminData));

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
            if (dirtyNow()) {
                saveDraftNow();
                if (!confirm('Неопубликованные изменения сохранены в черновик. Выйти из админки?')) return;
            }
            if (livePreviewOn) closeLivePreview();
            localStorage.removeItem(SESSION_KEY);
            adminModal.classList.remove('is-open');
            document.body.style.overflow = '';
        });

        document.getElementById('adminClose').addEventListener('click', () => {
            if (livePreviewOn) closeLivePreview();
            adminModal.classList.remove('is-open');
            document.body.style.overflow = '';
            const preview = adminModal.querySelector('.admin-preview');
            if (preview) preview.classList.remove('is-overlay');
            if (dirtyNow()) {
                scheduleDraftSave();
                window.ObrazToast && window.ObrazToast.show('Черновик сохранён — правки не потеряются');
            }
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
            if (searchInput) searchInput.value = '';
            if (livePreviewOn) {
                const url = livePreviewUrl();
                if (url) { if (liveFrame) liveFrame.src = url; }
                else closeLivePreview();
            }
            updateUI();
        });

        document.getElementById('adminSaveBtn').addEventListener('click', saveDraftNow);

        document.getElementById('adminPublishBtn').addEventListener('click', publishNow);

        document.getElementById('adminSectionReset').addEventListener('click', () => {
            if (!confirm('Сбросить текущую секцию к базовым данным?')) return;
            pushHistory('section-reset');
            const defaults = defaultsSnapshot();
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
            hasChanges = dirtyNow();
            scheduleDraftSave();
            updateStatus();
            updateUI();
        });

        document.getElementById('adminPreviewToggle').addEventListener('click', () => {
            const preview = adminModal.querySelector('.admin-preview');
            if (preview) preview.classList.toggle('is-overlay');
        });

        document.getElementById('adminLivePreviewBtn').addEventListener('click', toggleLivePreview);

        document.getElementById('adminOpenPage').addEventListener('click', () => {
            const file = PAGE_FILES[currentPage] || (currentPage === 'index' ? 'index.html' : '');
            if (file && currentPage !== 'overview' && currentPage !== 'settings' && currentPage !== 'requests') window.open(file, '_blank');
            else window.open(SITE_URL, '_blank');
        });

        if (undoBtn) undoBtn.addEventListener('click', doUndo);
        if (redoBtn) redoBtn.addEventListener('click', doRedo);

        if (searchInput) {
            searchInput.addEventListener('input', () => {
                applyFieldFilter();
                if (livePreviewOn && currentPage !== 'overview' && currentPage !== 'settings') {}
            });
        }
        if (searchClear) searchClear.addEventListener('click', () => {
            if (searchInput) { searchInput.value = ''; applyFieldFilter(); }
        });

        // Делегированные обработчики для динамических элементов редактора
        formContainer.addEventListener('click', (e) => {
            const t = e.target instanceof Element ? e.target : null;
            if (!t) return;

            const navPage = t.closest('[data-goto-page]');
            if (navPage) {
                pageSelect.value = navPage.dataset.gotoPage;
                pageSelect.dispatchEvent(new Event('change'));
                return;
            }
            const navSec = t.closest('[data-goto-section]');
            if (navSec) {
                const p = navSec.dataset.gotoPage || 'index';
                pageSelect.value = p;
                currentPage = p;
                currentSection = navSec.dataset.gotoSection;
                updateUI();
                return;
            }
            if (t.closest('#adminBindBtn') || t.closest('[data-pub-action="save-token"]')) {
                readSettingsForm();
                window.ObrazToast && window.ObrazToast.show('Настройки публикации сохранены в этом браузере');
                renderEditor();
                return;
            }
            if (t.closest('[data-pub-action="check"]')) {
                readSettingsForm();
                checkGithubAccess();
                return;
            }
            if (t.closest('[data-pub-action="publish"]')) { readSettingsForm(); publishNow(); return; }
            if (t.closest('[data-pub-action="download"]')) { downloadDataJson(); return; }
            if (t.closest('[data-pub-action="reset-all"]')) {
                if (!confirm('Сбросить весь контент к базовым данным? Неопубликованные правки в этом браузере будут потеряны.')) return;
                pushHistory('reset');
                adminData = defaultsSnapshot();
                hasChanges = dirtyNow();
                scheduleDraftSave();
                updateStatus();
                updateUI();
                window.ObrazToast && window.ObrazToast.show('Данные сброшены к базовым — опубликуйте, чтобы применить на сайте');
                return;
            }
            if (t.closest('[data-pub-action="discard-draft"]')) {
                if (!confirm('Удалить черновик и вернуться к опубликованной версии сайта?')) return;
                removeDraft();
                draftSavedAt = null;
                undoStack.length = 0; redoStack.length = 0;
                applyPublishedState(window.ObrazStore.load(), window.ObrazStore.getMeta && window.ObrazStore.getMeta());
                updateUI();
                window.ObrazToast && window.ObrazToast.show('Черновик удалён');
                return;
            }
            if (t.closest('#adminReviewInvite')) {
                const nm = prompt('Имя клиента для приглашения (необязательно):') || '';
                let url = new URL('reviews.html', location.href).href + '?review=1';
                if (nm.trim()) url += '&name=' + encodeURIComponent(nm.trim());
                const done = () => window.ObrazToast && window.ObrazToast.show('Ссылка для отзыва скопирована');
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(url).then(done, () => prompt('Скопируйте ссылку:', url));
                } else {
                    prompt('Скопируйте ссылку:', url);
                }
                return;
            }
            if (t.closest('[data-req-copy]')) {
                const btn = t.closest('[data-req-copy]');
                const list = loadRequests();
                const r = list[Number(btn.dataset.reqCopy)];
                const val = r ? (r.contact || '') : '';
                const done = () => window.ObrazToast && window.ObrazToast.show('Контакт скопирован');
                if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(val).then(done, () => {});
                return;
            }
            if (t.closest('#adminReqExport')) {
                exportRequestsCsv();
                return;
            }
        });

        formContainer.addEventListener('change', (e) => {
            const t = e.target;
            if (!(t instanceof HTMLElement)) return;
            if (t.dataset.reqStatus !== undefined) {
                const list = loadRequests();
                const i = Number(t.dataset.reqStatus);
                if (list[i]) { list[i].status = t.value; saveRequests(list); updateUI(); }
                return;
            }
            if (t.id === 'adminReqFilter') { requestFilter = t.value; updateUI(); return; }
            if (t.id === 'pubShowToken') {
                const inp = document.getElementById('pubToken');
                if (inp) inp.type = t.checked ? 'text' : 'password';
                return;
            }
            if (t.id === 'adminImportInput') {
                const file = t.files && t.files[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = (ev) => {
                    try {
                        const parsed = JSON.parse(ev.target.result);
                        pushHistory('import');
                        adminData = stripMeta(mergeDefaults(defaultsSnapshot(), stripMeta(parsed)));
                        hasChanges = dirtyNow();
                        scheduleDraftSave();
                        updateStatus();
                        updateUI();
                        window.ObrazToast && window.ObrazToast.show('Данные импортированы — проверьте и опубликуйте');
                    } catch (err) {
                        alert('Ошибка импорта: ' + err.message);
                    }
                };
                reader.readAsText(file);
                t.value = '';
            }
        });

        formContainer.addEventListener('input', (e) => {
            const t = e.target;
            if (!(t instanceof HTMLElement)) return;
            if (t.id === 'adminReqSearch') {
                requestQuery = t.value;
                applyRequestFilter();
            } else if (t.dataset.reqNote !== undefined) {
                const list = loadRequests();
                const i = Number(t.dataset.reqNote);
                if (list[i]) { list[i].note = t.value; saveRequests(list); }
            }
        });

        // Ctrl/⌘+S — черновик, Ctrl/⌘+Z — отмена, Ctrl/⌘+Shift+Z — вернуть
        document.addEventListener('keydown', (e) => {
            if (!adminModal.classList.contains('is-open')) return;
            const mod = e.metaKey || e.ctrlKey;
            const key = (e.key || '').toLowerCase();
            const target = e.target;
            const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

            if (mod && key === 's') {
                e.preventDefault();
                saveDraftNow();
            } else if (mod && key === 'z' && !typing) {
                e.preventDefault();
                if (e.shiftKey) doRedo(); else doUndo();
            } else if (mod && key === 'p' && e.shiftKey) {
                e.preventDefault();
                toggleLivePreview();
            } else if (key === 'escape' && !document.querySelector('.modal.is-open:not(#adminModal)')) {
                const preview = adminModal.querySelector('.admin-preview');
                if (preview && preview.classList.contains('is-overlay')) preview.classList.remove('is-overlay');
            }
        });

        // Если data.json пришёл с сервера после открытия — обновляем базовую линию
        const syncFromStore = () => {
            if (!adminModal.classList.contains('is-open')) return;
            if (dirtyNow() || draftSavedAt) return;
            const published = stripMeta(clone(window.ObrazStore.load()));
            if (JSON.stringify(published) !== publishedBaseline) {
                applyPublishedState(published, window.ObrazStore.getMeta && window.ObrazStore.getMeta());
                updateUI();
            }
        };
        if (window.ObrazStore.ready) window.ObrazStore.ready().then(syncFromStore);
        window.addEventListener('obraz:data-changed', syncFromStore);

        checkSession();
    };

    const openAdmin = () => {
        adminModal.classList.add('is-open');
        document.body.style.overflow = 'hidden';
        const loaded = loadInitialAdminData();
        adminData = loaded.data;
        hasChanges = dirtyNow();
        undoStack.length = 0;
        redoStack.length = 0;
        updateHistoryButtons();
        updateStatus();
        updateUI();
        if (loaded.restored) {
            window.ObrazToast && window.ObrazToast.show('Восстановлен неопубликованный черновик от ' + fmtDate(new Date(draftSavedAt).toISOString()));
        }
    };

    const PAGE_LABELS = { overview: 'Обзор', index: 'Главная', about: 'О себе', journal: 'Журнал', reviews: 'Отзывы', documents: 'Документы', requests: 'Заявки с сайта', settings: 'Публикация и настройки' };
    const SECTION_LABELS = {
        hero: 'Hero', about: 'О себе', directions: 'Направления', services: 'Услуги', process: 'Процесс',
        quiz: 'Навигатор', result: 'Результат', reviews: 'Отзывы', faq: 'FAQ', marquee: 'Бегущая строка',
        contact: 'Контакты', site: 'Сайт и контакты'
    };

    const updateStatus = () => {
        hasChanges = dirtyNow();
        const next = hasChanges ? 'inline-block' : 'none';
        if (statusBadge.style.display !== next) statusBadge.style.display = next;
        if (statusText) {
            let info = '';
            if (currentPage === 'index') {
                info = 'Главная → ' + (SECTION_LABELS[currentSection] || currentSection || '');
            } else {
                info = PAGE_LABELS[currentPage] || 'Редактор контента';
            }
            const meta = window.ObrazStore && window.ObrazStore.getMeta ? window.ObrazStore.getMeta() : null;
            if (meta && meta.updatedAt) info += ' · на сайте версия от ' + fmtDate(meta.updatedAt);
            if (hasChanges && draftSavedAt) info += ' · черновик сохранён ' + new Date(draftSavedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
            if (statusText.textContent !== info) statusText.textContent = info;
        }
    };

    const schedulePreview = (delay = 220) => {
        if (previewTimer) clearTimeout(previewTimer);
        previewTimer = setTimeout(() => {
            previewTimer = null;
            if (livePreviewOn) sendPreviewData();
            else renderPreview();
        }, delay);
    };

    const livePreviewUrl = () => {
        const page = PAGE_FILES[currentPage] || '';
        return page ? page + '?preview=1' : '';
    };

    const sendPreviewData = () => {
        if (!liveFrame || !liveFrame.contentWindow || !adminData) return;
        try {
            liveFrame.contentWindow.postMessage({ type: 'obraz:preview-data', data: stripMeta(adminData) }, location.origin);
        } catch (e) {}
    };

    const openLivePreview = () => {
        const url = livePreviewUrl();
        if (!url) {
            window.ObrazToast && window.ObrazToast.show('Для этой вкладки нет страницы для живого просмотра');
            return;
        }
        livePreviewOn = true;
        previewContainer.innerHTML = '<iframe id="adminLiveFrame" class="admin-live-frame" title="Живое превью"></iframe>';
        liveFrame = document.getElementById('adminLiveFrame');
        liveFrame.addEventListener('load', () => {
            sendPreviewData();
            setTimeout(sendPreviewData, 350);
        });
        liveFrame.src = url;
        const btn = document.getElementById('adminLivePreviewBtn');
        if (btn) { btn.classList.add('is-active'); btn.textContent = 'Выключить живой сайт'; btn.setAttribute('aria-pressed', 'true'); }
        if (searchRow) searchRow.style.display = '';
    };

    const closeLivePreview = () => {
        livePreviewOn = false;
        liveFrame = null;
        const btn = document.getElementById('adminLivePreviewBtn');
        if (btn) { btn.classList.remove('is-active'); btn.textContent = 'Живой сайт'; btn.setAttribute('aria-pressed', 'false'); }
        renderPreview();
    };

    const toggleLivePreview = () => {
        if (livePreviewOn) closeLivePreview();
        else openLivePreview();
    };

    const updateUI = () => {
        updateStatus();
        renderEditor();
        schedulePreview();
    };

    const validateRequired = () => {
        let problems = 0;
        const messages = [];
        const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
        const isUrl = (v) => /^https?:\/\//i.test(v);

        const getVal = (path) => {
            const v = getByPath(adminData, path);
            return v == null ? '' : v;
        };

        REQUIRED_PATHS.forEach((path) => {
            const v = getVal(path);
            if (typeof v !== 'string' || !v.trim()) {
                problems++;
                messages.push(path + ' — пустое обязательное поле');
            }
        });

        ['site.email', 'site.formEmail'].forEach((path) => {
            const v = String(getVal(path) || '').trim();
            if (v && !isEmail(v)) { problems++; messages.push(path + ' — некорректный e-mail'); }
        });
        ['site.telegram', 'site.whatsapp', 'site.webhookUrl'].forEach((path) => {
            const v = String(getVal(path) || '').trim();
            if (v && !isUrl(v)) { problems++; messages.push(path + ' — нужна ссылка http(s)://'); }
        });

        formContainer.querySelectorAll('[data-bind]').forEach((input) => {
            const path = input.dataset.bind;
            const val = String(input.value || '').trim();
            let bad = false;
            if (REQUIRED_PATHS.has(path) && !val) bad = true;
            if ((path === 'site.email' || path === 'site.formEmail') && val && !isEmail(val)) bad = true;
            if ((path === 'site.telegram' || path === 'site.whatsapp' || path === 'site.webhookUrl') && val && !isUrl(val)) bad = true;
            input.classList.toggle('is-invalid', bad);
        });

        if (problems) {
            window.ObrazToast && window.ObrazToast.show('Проверьте данные: ' + messages.slice(0, 2).join('; ') + (problems > 2 ? ' и ещё ' + (problems - 2) : ''));
        }
        return problems;
    };

    const applyRequestFilter = () => {
        if (!formContainer) return;
        const q = (requestQuery || '').trim().toLowerCase();
        let shown = 0;
        formContainer.querySelectorAll('.admin-request').forEach((el) => {
            const status = el.dataset.reqState || 'new';
            const hay = (el.textContent || '').toLowerCase();
            const okStatus = requestFilter === 'all' || status === requestFilter;
            const okQ = !q || hay.includes(q);
            const show = okStatus && okQ;
            el.style.display = show ? '' : 'none';
            if (show) shown++;
        });
        const info = document.getElementById('adminReqCount');
        if (info) info.textContent = shown ? ('Показано: ' + shown) : '';
    };

    const exportRequestsCsv = () => {
        const list = loadRequests();
        if (!list.length) {
            window.ObrazToast && window.ObrazToast.show('Заявок нет');
            return;
        }
        const escCsv = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
        const rows = [['Дата', 'Имя', 'Контакт', 'Роль', 'Сообщение', 'Статус', 'Заметка'].map(escCsv).join(';')];
        const st = { new: 'Новая', in_progress: 'В работе', done: 'Обработана' };
        list.forEach((r) => {
            rows.push([
                r.ts ? new Date(r.ts).toLocaleString('ru-RU') : '',
                r.name || '', r.contact || '', r.role || '', r.message || '',
                st[r.status || 'new'] || r.status || '', r.note || ''
            ].map(escCsv).join(';'));
        });
        const blob = new Blob(['\ufeff' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'zayavki-' + new Date().toISOString().slice(0, 10) + '.csv';
        a.click();
        URL.revokeObjectURL(url);
    };

    const buildOverviewHtml = () => {
        const d = adminData || {};
        const meta = window.ObrazStore && window.ObrazStore.getMeta ? window.ObrazStore.getMeta() : null;
        const reviews = (d.reviewsPage && d.reviewsPage.items) || [];
        const published = reviews.filter(r => !r.status || r.status === 'published').length;
        const pending = reviews.length - published;
        const reqs = loadRequests();
        const newReqs = reqs.filter(r => !r.status || r.status === 'new').length;
        const cfg = readPubConfig();
        const hasToken = !!String(cfg.token || '').trim();
        const draftsInfo = hasChanges ? 'Есть неопубликованные изменения' : 'Опубликованная версия';
        const publishedAt = meta && meta.updatedAt ? fmtDate(meta.updatedAt) : '—';
        const site = d.site || {};
        const emailPlaceholder = /@example\.(com|org|net)$/i.test(site.email || '');
        const formOn = !!(site.webhookUrl || site.formEmail || (!emailPlaceholder && site.email));

        const warnings = [];
        if (emailPlaceholder) warnings.push({ text: 'В разделе «Сайт» указан шаблонный e-mail hello@example.com — замените на реальный.', label: 'Открыть «Сайт»', attr: 'data-goto-section="site"' });
        if (/79000000000/.test(site.whatsapp || '')) warnings.push({ text: 'WhatsApp-ссылка содержит шаблонный номер 7 900 000-00-00 — укажите настоящий.', label: 'Открыть «Сайт»', attr: 'data-goto-section="site"' });
        if (!hasToken) warnings.push({ text: 'GitHub-токен не настроен: публикация пока недоступна.', label: 'Настроить публикацию', attr: 'data-goto-page="settings"' });
        if (!formOn) warnings.push({ text: 'Доставка заявок не настроена — формы пока не доходят до владельца.', label: 'Настроить доставку', attr: 'data-goto-page="settings"' });

        return `
            <div class="admin-overview">
                <div class="admin-overview__head">
                    <div>
                        <h2 class="admin-overview__title">Обзор</h2>
                        <p class="admin-overview__sub">${esc(draftsInfo)} · на сайте: ${esc(publishedAt)}</p>
                    </div>
                    <div class="admin-overview__actions">
                        <button type="button" class="btn btn--primary" data-pub-action="publish">Опубликовать на сайте</button>
                        <button type="button" class="btn btn--ghost" data-goto-page="settings">Настройки публикации</button>
                    </div>
                </div>
                <div class="admin-stats">
                    <button type="button" class="admin-stat" data-goto-page="reviews">
                        <span class="admin-stat__num">${reviews.length}</span>
                        <span class="admin-stat__label">Отзывов</span>
                        <span class="admin-stat__hint">${published} опубл. · ${pending} на модерации</span>
                    </button>
                    <button type="button" class="admin-stat" data-goto-page="requests">
                        <span class="admin-stat__num">${reqs.length}</span>
                        <span class="admin-stat__label">Заявок в этом браузере</span>
                        <span class="admin-stat__hint">${newReqs} новых</span>
                    </button>
                    <button type="button" class="admin-stat" data-goto-page="journal">
                        <span class="admin-stat__num">${((d.journalPage && d.journalPage.items) || []).length}</span>
                        <span class="admin-stat__label">Статей в журнале</span>
                        <span class="admin-stat__hint">страница «Журнал»</span>
                    </button>
                    <button type="button" class="admin-stat" data-goto-page="documents">
                        <span class="admin-stat__num">${((d.documentsPage && d.documentsPage.docs) || []).length}</span>
                        <span class="admin-stat__label">Документов</span>
                        <span class="admin-stat__hint">страница «Документы»</span>
                    </button>
                </div>
                <div class="admin-panel">
                    <h3 class="admin-panel__title">Быстрый переход</h3>
                    <div class="admin-quick">
                        <button type="button" class="admin-quick__btn" data-goto-section="hero">Hero</button>
                        <button type="button" class="admin-quick__btn" data-goto-section="services">Услуги</button>
                        <button type="button" class="admin-quick__btn" data-goto-section="directions">Направления</button>
                        <button type="button" class="admin-quick__btn" data-goto-section="faq">FAQ</button>
                        <button type="button" class="admin-quick__btn" data-goto-section="contact">Контакты</button>
                        <button type="button" class="admin-quick__btn" data-goto-section="site">Сайт и контакты</button>
                        <button type="button" class="admin-quick__btn" data-goto-page="reviews">Отзывы</button>
                        <button type="button" class="admin-quick__btn" data-goto-page="settings">Публикация</button>
                    </div>
                </div>
                <div class="admin-panel">
                    <h3 class="admin-panel__title">Что требует внимания</h3>
                    ${warnings.length
                        ? `<ul class="admin-warn-list">${warnings.map(w => `<li><span>${esc(w.text)}</span> <button type="button" class="admin-link-btn" ${w.attr}>${esc(w.label)}</button></li>`).join('')}</ul>`
                        : '<p class="admin-ok">Всё настроено: публикация и доставка заявок работают.</p>'}
                </div>
                <div class="admin-panel">
                    <h3 class="admin-panel__title">Как это работает</h3>
                    <ol class="admin-how">
                        <li>Вы вносите правки в разделах слева — они сохраняются в черновик этого браузера.</li>
                        <li>Нажимаете «Опубликовать» — файл <code>data.json</code> обновляется в репозитории на GitHub.</li>
                        <li>Через 1–2 минуты все посетители на любых устройствах видят новую версию сайта.</li>
                        <li>Заявки и отзывы с формы приходят на указанный e-mail или webhook (раздел «Публикация и настройки»).</li>
                    </ol>
                </div>
            </div>`;
    };

    const buildSettingsHtml = () => {
        const cfg = readPubConfig();
        const meta = window.ObrazStore && window.ObrazStore.getMeta ? window.ObrazStore.getMeta() : null;
        const site = adminData.site || {};
        const draft = readDraft();
        return `
            <div class="admin-settings">
                <section class="admin-panel">
                    <h3 class="admin-panel__title">Публикация на GitHub (источник правды сайта)</h3>
                    <p class="admin-note" style="margin-top:0;">Сайт хранит контент в файле <code>data.json</code> в репозитории. Публикация обновляет этот файл через GitHub API — после этого изменения видят все посетители. Токен хранится только в этом браузере и никогда не попадает на сайт.</p>
                    <label class="form__label">Владелец репозитория (GitHub username)<input type="text" id="pubOwner" class="form__input" value="${esc(cfg.owner)}" autocomplete="off"></label>
                    <label class="form__label">Репозиторий<input type="text" id="pubRepo" class="form__input" value="${esc(cfg.repo)}" autocomplete="off"></label>
                    <label class="form__label">Ветка<input type="text" id="pubBranch" class="form__input" value="${esc(cfg.branch)}" autocomplete="off"></label>
                    <label class="form__label">Файл<input type="text" id="pubPath" class="form__input" value="${esc(cfg.path)}" autocomplete="off"></label>
                    <label class="form__label">GitHub-токен (fine-grained, Contents: Read and write)<input type="password" id="pubToken" class="form__input" value="${esc(cfg.token)}" placeholder="github_pat_…" autocomplete="off"></label>
                    <label class="admin-check"><input type="checkbox" id="pubShowToken"> Показать токен</label>
                    <p class="admin-hint">Где взять: GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token. Repository access: только <strong>${esc(cfg.owner)}/${esc(cfg.repo)}</strong>. Permissions → Repository permissions → <strong>Contents: Read and write</strong>. Скопируйте токен и вставьте сюда.</p>
                    <div class="admin-settings__row">
                        <button type="button" class="btn btn--ghost" data-pub-action="save-token">Сохранить настройки</button>
                        <button type="button" class="btn btn--ghost" data-pub-action="check">Проверить доступ</button>
                        <button type="button" class="btn btn--primary" data-pub-action="publish">Опубликовать на сайте</button>
                        <button type="button" class="btn btn--ghost" data-pub-action="download">Скачать data.json</button>
                    </div>
                    <div id="pubStatus" class="admin-pub-status">${meta && meta.updatedAt ? 'На сайте версия от ' + esc(fmtDate(meta.updatedAt)) : ''}${cfg.lastCommit ? ' · последний коммит ' + esc(cfg.lastCommit) : ''}</div>
                    <p class="admin-hint">Запасной вариант без токена: «Скачать data.json», затем на GitHub открыть файл <code>data.json</code> → «Edit» → вставить содержимое скачанного файла → Commit changes. Через 1–2 минуты сайт обновится для всех.</p>
                </section>
                <section class="admin-panel">
                    <h3 class="admin-panel__title">Доставка заявок и отзывов</h3>
                    <p class="admin-note" style="margin-top:0;">Эти поля сохраняются в data.json и публикуются вместе с сайтом. Формы отправляют заявки на указанный e-mail через FormSubmit или на ваш webhook.</p>
                    <label class="form__label">E-mail для заявок (FormSubmit)<input type="email" class="form__input" data-bind="site.formEmail" value="${esc(site.formEmail || '')}" placeholder="name@example.ru"></label>
                    <label class="form__label">Webhook URL (Google Apps Script, Cloudflare Worker, Make и т.п.)<input type="url" class="form__input" data-bind="site.webhookUrl" value="${esc(site.webhookUrl || '')}" placeholder="https://…"></label>
                    <p class="admin-hint">FormSubmit при первой отправке пришлёт на e-mail письмо активации — подтвердите его, и заявки начнут приходить. Webhook получает POST с JSON: _type (request/review), name, contact, message и т.д. Если указаны оба канала, используется webhook, а при ошибке — e-mail.</p>
                </section>
                <section class="admin-panel">
                    <h3 class="admin-panel__title">Данные и резервные копии</h3>
                    <div class="admin-settings__row">
                        <button type="button" class="btn btn--ghost" data-pub-action="download">Скачать data.json</button>
                        <label class="btn btn--ghost" style="cursor:pointer; margin:0;">Импорт из JSON<input type="file" id="adminImportInput" accept=".json,application/json" style="display:none;"></label>
                        <button type="button" class="btn btn--ghost" data-pub-action="reset-all">Сбросить всё к базовым</button>
                    </div>
                    <p class="admin-hint">Импорт загружает data.json в черновик (ничего не публикует). «Сбросить всё» возвращает базовые тексты сайта — после этого нужно нажать «Опубликовать».</p>
                </section>
                <section class="admin-panel">
                    <h3 class="admin-panel__title">Черновик</h3>
                    <p class="admin-note" style="margin-top:0;">${draft ? 'Неопубликованный черновик сохранён ' + esc(fmtDate(new Date(draft.savedAt || Date.now()).toISOString())) + '.' : 'Неопубликованного черновика нет — вы видите опубликованную версию.'}</p>
                    <button type="button" class="btn btn--ghost" data-pub-action="discard-draft">Удалить черновик и вернуться к опубликованной версии</button>
                </section>
            </div>`;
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
                    <label class="form__label">E-mail для заявок с формы (FormSubmit, необязательно)<input type="email" class="form__input" data-bind="site.formEmail" value="${esc(adminData.site.formEmail || '')}" placeholder="name@example.ru"></label>
                    <label class="form__label">Webhook для заявок (URL, необязательно)<input type="url" class="form__input" data-bind="site.webhookUrl" value="${esc(adminData.site.webhookUrl || '')}" placeholder="https://…"></label>
                    <p class="admin-hint">Заявки и отзывы с формы уходят на этот e-mail (через FormSubmit) или на webhook. Если оба пусты — форма предложит посетителю написать в Telegram/на почту.</p>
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
            html += `<button type="button" class="btn btn--ghost" id="adminReviewInvite" style="width:100%;">🔗 Скопировать ссылку-приглашение для отзыва</button>`;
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
            const site = adminData.site || {};
            const emailPlaceholder = /@example\.(com|org|net)$/i.test(site.email || '');
            const deliveryOn = !!(site.webhookUrl || site.formEmail || (!emailPlaceholder && site.email));
            html += `<div class="admin-note">${deliveryOn
                ? 'Настоящие заявки со всех устройств приходят на ' + esc(site.formEmail || site.email) + (site.webhookUrl ? ' и ваш webhook' : '') + '. Ниже — копии заявок, отправленных с этого браузера, для проверки.'
                : '⚠ Доставка заявок ещё не настроена — заявки с других устройств до вас не дойдут. Укажите e-mail для заявок в «Публикация и настройки» или на вкладке «Сайт».'}</div>`;
            if (!reqs.length) {
                html += `<div class="admin-empty">Пока нет заявок в этом браузере. Отправьте тестовую заявку с формы на сайте — она появится здесь.</div>`;
            } else {
                html += `
                    <div class="admin-req-toolbar">
                        <input type="search" id="adminReqSearch" class="form__input" placeholder="Поиск по заявкам…" value="${esc(requestQuery)}">
                        <select id="adminReqFilter" class="form__input" style="width:auto;">
                            <option value="all" ${requestFilter === 'all' ? 'selected' : ''}>Все</option>
                            <option value="new" ${requestFilter === 'new' ? 'selected' : ''}>Новые</option>
                            <option value="in_progress" ${requestFilter === 'in_progress' ? 'selected' : ''}>В работе</option>
                            <option value="done" ${requestFilter === 'done' ? 'selected' : ''}>Обработаны</option>
                        </select>
                        <button type="button" class="btn btn--ghost" id="adminReqExport">Экспорт CSV</button>
                        <span id="adminReqCount" class="admin-search-info"></span>
                    </div>`;
                const stLabels = { new: 'Новая', in_progress: 'В работе', done: 'Обработана' };
                reqs.forEach((r, i) => {
                    const when = r.ts ? new Date(r.ts).toLocaleString('ru-RU') : '';
                    const roleLabel = { parent: 'Родитель', teen: 'Подросток', student: 'Студент', adult: 'Взрослый' }[r.role] || r.role || '—';
                    const status = r.status || 'new';
                    html += `
                        <div class="admin-card-item admin-request" data-req-state="${esc(status)}">
                            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                                <div>
                                    <strong>${esc(r.name || 'Без имени')}</strong>
                                    <div class="admin-request__meta">${esc(when)} · ${esc(roleLabel)}</div>
                                </div>
                                <button class="admin-btn-del" data-del-request="${i}">Удалить</button>
                            </div>
                            <div class="admin-request__contact"><strong>Контакт:</strong> ${esc(r.contact || '—')} <button type="button" class="admin-link-btn" data-req-copy="${i}">копировать</button></div>
                            ${r.message ? `<div class="admin-request__msg">${esc(r.message)}</div>` : ''}
                            <div class="admin-req-row">
                                <label class="form__label" style="flex:1;">Статус
                                    <select class="form__input" data-req-status="${i}">
                                        ${Object.keys(stLabels).map(k => `<option value="${k}" ${status === k ? 'selected' : ''}>${stLabels[k]}</option>`).join('')}
                                    </select>
                                </label>
                                <label class="form__label" style="flex:1;">Заметка
                                    <input type="text" class="form__input" data-req-note="${i}" value="${esc(r.note || '')}" placeholder="Например: договорились на вторник">
                                </label>
                            </div>
                        </div>
                    `;
                });
                html += `<button class="btn btn--ghost" id="adminClearRequests" style="width:100%;">Очистить все локальные заявки</button>`;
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
        } else if (currentPage === 'overview') {
            currentSection = 'overview';
            html += buildOverviewHtml();
        } else if (currentPage === 'settings') {
            currentSection = 'settings';
            html += buildSettingsHtml();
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
                pushHistory('drag');
                const [moved] = arr.splice(payload.idx, 1);
                arr.splice(toIdx, 0, moved);
                hasChanges = dirtyNow();
                scheduleDraftSave();
                updateStatus();
                updateUI();
            });
        });

        if (searchRow) searchRow.style.display = (currentPage === 'overview' || currentPage === 'settings' || currentPage === 'requests') ? 'none' : '';
        const secResetBtn = document.getElementById('adminSectionReset');
        if (secResetBtn) secResetBtn.style.display = (currentPage === 'overview' || currentPage === 'settings' || currentPage === 'requests') ? 'none' : '';
        applyFieldFilter();
        if (currentPage === 'requests') applyRequestFilter();
        updateHistoryButtons();
    };

    const updateData = (path, value) => {
        pushHistory(path);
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
        hasChanges = dirtyNow();
        updateStatus();
        scheduleDraftSave();
        schedulePreview();
    };

    const removeItem = (path) => {
        if (!confirm('Удалить этот элемент?')) return;
        const keys = path.split('.');
        const idx = Number(keys.pop());
        const arr = getByPath(adminData, keys.join('.'));
        if (!Array.isArray(arr)) return;
        pushHistory('remove:' + path);
        arr.splice(idx, 1);
        hasChanges = dirtyNow();
        scheduleDraftSave();
        updateStatus();
        updateUI();
        window.ObrazToast && window.ObrazToast.show('Элемент удалён');
    };

    const addItem = (path, newItem) => {
        pushHistory('add:' + path);
        let arr = getByPath(adminData, path);
        if (!Array.isArray(arr)) { setByPath(adminData, path, []); arr = getByPath(adminData, path); }
        arr.push(newItem);
        hasChanges = dirtyNow();
        scheduleDraftSave();
        updateStatus();
        updateUI();
        window.ObrazToast && window.ObrazToast.show('Элемент добавлен');
    };

    const moveItem = (path, idx, delta) => {
        const arr = getByPath(adminData, path);
        if (!Array.isArray(arr)) return;
        const to = idx + delta;
        if (to < 0 || to >= arr.length) return;
        pushHistory('move:' + path);
        const [m] = arr.splice(idx, 1);
        arr.splice(to, 0, m);
        hasChanges = dirtyNow();
        scheduleDraftSave();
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
        } else if (currentPage === 'overview' || currentPage === 'settings') {
            const meta = window.ObrazStore && window.ObrazStore.getMeta ? window.ObrazStore.getMeta() : null;
            html = block(currentPage === 'overview' ? 'Обзор' : 'Публикация', `
                <h2 class="pv-title">${hasChanges ? 'Есть неопубликованные изменения' : 'Опубликованная версия'}</h2>
                <p class="pv-text">На сайте: ${esc(meta && meta.updatedAt ? fmtDate(meta.updatedAt) : '—')}</p>
                <p class="pv-muted">Кнопка «Опубликовать» обновляет data.json в GitHub — новую версию получают все посетители.</p>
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