(function () {
    // Важно: внутри iframe (живое превью) и на страницах ?preview=1 админка не запускается.
    // Иначе при активной сессии она открывалась бы вложенно внутри собственного предпросмотра.
    if (window.self !== window.top || new URLSearchParams(location.search).has('preview')) return;

    // Пароля в коде больше нет: вход по PIN-коду, хэш которого хранится только в браузере владельца
    const PIN_KEY = 'obraz_admin_pin_v1';
    const PIN_GUARD_KEY = 'obraz_admin_pin_guard_v1';
    const readPinGuard = () => { try { const g = JSON.parse(localStorage.getItem(PIN_GUARD_KEY) || '{}'); return g && typeof g === 'object' ? g : {}; } catch (e) { return {}; } };
    const savePinGuard = (g) => { try { localStorage.setItem(PIN_GUARD_KEY, JSON.stringify(g)); } catch (e) {} };
    const pinGuardLeft = () => { const g = readPinGuard(); return g.until && g.until > Date.now() ? Math.ceil((g.until - Date.now()) / 1000) : 0; };
    const registerPinFail = () => {
        const g = readPinGuard();
        g.fails = (Number(g.fails) || 0) + 1;
        if (g.fails >= 5) {
            const steps = [60, 120, 300, 900];
            const sec = steps[Math.min(steps.length - 1, g.fails - 5)];
            g.until = Date.now() + sec * 1000;
        }
        savePinGuard(g);
        return g;
    };
    const resetPinGuard = () => { try { localStorage.removeItem(PIN_GUARD_KEY); } catch (e) {} };
    const SESSION_KEY = 'obraz_admin_session_v2';
    const LEGACY_SESSION_KEY = 'obraz_admin_session';
    const HIDE_TRIGGER_KEY = 'obraz_admin_hide_trigger';
    const HISTORY_KEY = 'obraz_admin_history_v1';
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
    const genSalt = () => {
        const a = new Uint8Array(16);
        if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
        else for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256);
        return Array.from(a).map(b => b.toString(16).padStart(2, '0')).join('');
    };
    const hashPin = async (pin, salt) => {
        const data = new TextEncoder().encode(salt + ':' + pin);
        if (window.crypto && crypto.subtle && crypto.subtle.digest) {
            const buf = await crypto.subtle.digest('SHA-256', data);
            return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
        }
        let h = 2166136261;
        for (let i = 0; i < data.length; i++) { h ^= data[i]; h = Math.imul(h, 16777619); }
        return 'fnv' + (h >>> 0).toString(16);
    };
    const readPin = () => {
        try { return JSON.parse(localStorage.getItem(PIN_KEY) || 'null'); } catch (e) { return null; }
    };
    const hasPin = () => !!readPin();
    const savePin = async (pin) => {
        const salt = genSalt();
        const hash = await hashPin(pin, salt);
        localStorage.setItem(PIN_KEY, JSON.stringify({ salt, hash, savedAt: Date.now() }));
    };
    const verifyPin = async (pin) => {
        const st = readPin();
        if (!st) return false;
        return (await hashPin(pin, st.salt)) === st.hash;
    };
    const hasSession = () => {
        try { return sessionStorage.getItem(SESSION_KEY) === 'true' || localStorage.getItem(SESSION_KEY) === 'true'; } catch (e) { return false; }
    };
    const setSession = (remember) => {
        try {
            sessionStorage.removeItem(SESSION_KEY);
            localStorage.removeItem(SESSION_KEY);
            (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, 'true');
        } catch (e) {}
    };
    const clearSession = () => {
        try { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY); } catch (e) {}
    };
    const readVersions = () => {
        try {
            const v = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
            return Array.isArray(v) ? v : [];
        } catch (e) { return []; }
    };
    const writeVersions = (list) => {
        try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 10))); } catch (e) {}
    };
    const pushVersion = (label) => {
        if (!adminData) return;
        try {
            const list = readVersions();
            const snap = JSON.stringify(stripMeta(adminData));
            if (list.length && list[0].snap === snap) return;
            list.unshift({ ts: Date.now(), label: label || 'Снимок', snap });
            writeVersions(list);
        } catch (e) {}
    };

    const readDraft = () => {
        try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (e) { return null; }
    };
    const removeDraft = () => { try { localStorage.removeItem(DRAFT_KEY); } catch (e) {} };
    const TOKEN_KEY = 'obraz_publish_token_v1';
    const readToken = () => {
        try { return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
    };
    const writeToken = (token, remember) => {
        try {
            sessionStorage.setItem(TOKEN_KEY, token || '');
            if (remember) localStorage.setItem(TOKEN_KEY, token || '');
            else localStorage.removeItem(TOKEN_KEY);
        } catch (e) {}
    };
    const readPubConfig = () => {
        let stored = {};
        try { stored = JSON.parse(localStorage.getItem(PUB_CFG_KEY) || '{}'); } catch (e) { stored = {}; }
        const legacyToken = stored && stored.token ? String(stored.token) : '';
        const cfg = Object.assign({}, DEFAULT_PUB, stored);
        delete cfg.token;
        if (legacyToken) {
            stored.token = '';
            try { localStorage.setItem(PUB_CFG_KEY, JSON.stringify(stored)); } catch (e) {}
            writeToken(legacyToken, false);
        }
        cfg.token = readToken() || legacyToken;
        try { cfg.rememberToken = localStorage.getItem(TOKEN_KEY) !== null; } catch (e) { cfg.rememberToken = false; }
        return cfg;
    };
    const writePubConfig = (cfg) => {
        const copy = Object.assign({}, cfg);
        const token = copy.token || '';
        const remember = !!copy.rememberToken;
        delete copy.token;
        delete copy.rememberToken;
        try { localStorage.setItem(PUB_CFG_KEY, JSON.stringify(copy)); } catch (e) {}
        writeToken(token, remember);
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
                <form class="modal__form" id="loginForm" autocomplete="off">
                    <p class="admin-hint" id="loginHint" style="margin:0 0 4px;">Введите PIN-код, чтобы открыть админку.</p>
                    <label class="form__label">PIN-код<input type="password" name="pin" id="adminPin" class="form__input" inputmode="numeric" minlength="4" maxlength="12" required placeholder="4–12 цифр"></label>
                    <label class="form__label" id="pinRepeatWrap" style="display:none;">Повторите PIN-код<input type="password" name="pinRepeat" id="adminPinRepeat" class="form__input" inputmode="numeric" maxlength="12" placeholder="Ещё раз"></label>
                    <label class="admin-check"><input type="checkbox" name="remember" id="adminRemember"> Запомнить меня на этом устройстве</label>
                    <p class="modal__error" id="loginError">Неверный PIN-код</p>
                    <button type="submit" class="btn btn--primary btn--full" id="loginSubmit">Войти</button>
                    <p class="admin-hint" id="pinResetWrap" style="display:none;margin:0;">Забыли PIN? <button type="button" class="admin-link-btn" id="pinResetBtn">Сбросить и задать новый</button></p>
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
                            <option value="stats">Статистика</option>
                            <option value="index">Главная</option>
                            <option value="about">О себе</option>
                            <option value="journal">Журнал</option>
                            <option value="reviews">Отзывы</option>
                            <option value="documents">Документы</option>
                            <option value="parents">Родителям</option>
                            <option value="teens">Подросткам</option>
                            <option value="requests">Заявки с сайта</option>
                            <option value="seo">SEO и соцсети</option>
                            <option value="media">Медиафайлы</option>
                            <option value="settings">Публикация и настройки</option>
                        </select>
                    </label>
                    <div class="admin-topbar__status" id="adminStatusText">Редактор контента</div>
                    <div class="admin-topbar__actions">
                        <div class="admin-more" id="adminMore">
                            <button class="btn btn--ghost admin-icon-btn" id="adminUndoBtn" title="Отменить (Ctrl+Z)" aria-label="Отменить" disabled>↶</button>
                            <button class="btn btn--ghost admin-icon-btn" id="adminRedoBtn" title="Вернуть (Ctrl+Shift+Z)" aria-label="Вернуть" disabled>↷</button>
                            <button class="btn btn--ghost admin-tool-btn" id="adminSaveBtn" title="Сохранить черновик в этом браузере (Ctrl/⌘ + S)">Сохранить черновик</button>
                            <button class="btn btn--ghost admin-icon-btn" id="adminClose" title="Закрыть админку (правки останутся в черновике)" aria-label="Закрыть">✕</button>
                            <button class="btn btn--ghost admin-icon-btn" id="adminHelpBtn" title="Инструкция и горячие клавиши (?)" aria-label="Инструкция">?</button>
                            <button class="btn btn--ghost admin-tool-btn" id="adminLogout">Выйти</button>
                        </div>
                        <button class="btn btn--primary admin-tool-btn admin-tour-btn" id="adminTourBtn" title="Показать все возможности админки — интерактивная экскурсия">✦ Все возможности</button>
                        <button class="btn btn--primary admin-tool-btn admin-tool-btn--save" id="adminPublishBtn" title="Опубликовать изменения для всех посетителей">Опубликовать на сайте</button>
                        <button class="btn btn--ghost admin-tool-btn admin-mobile-preview-btn" id="adminMobilePreviewBtn" title="Открыть предпросмотр" aria-label="Открыть предпросмотр" aria-expanded="false">Превью</button>
                        <button class="btn btn--ghost admin-icon-btn admin-more-btn" id="adminMoreBtn" title="Другие действия" aria-label="Другие действия" aria-expanded="false" aria-controls="adminMore">•••</button>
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
                            <input type="search" id="adminSearch" class="form__input" placeholder="Поиск по всем страницам и полям…" autocomplete="off">
                            <span id="adminSearchInfo" class="admin-search-info"></span>
                            <button type="button" class="btn btn--ghost admin-icon-btn" id="adminSearchClear" title="Очистить поиск" style="display:none;">×</button>
                        </div>
                        <div class="admin-search-global" id="adminGlobalResults" hidden></div>
                        <div class="admin-editor__body" id="adminFormContainer"></div>
                    </div>
                    <div class="admin-preview">
                        <div class="admin-preview__head">
                            <div class="admin-preview__title">Предпросмотр</div>
                            <div class="admin-preview__actions">
                                <div class="admin-width-switch" id="adminWidthSwitch" hidden>
                                    <button type="button" class="admin-width-btn is-active" data-live-width="desktop" title="Как на компьютере">Компьютер</button>
                                    <button type="button" class="admin-width-btn" data-live-width="tablet" title="Как на планшете">Планшет</button>
                                    <button type="button" class="admin-width-btn" data-live-width="phone" title="Как на телефоне">Телефон</button>
                                </div>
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

    const helpModalHtml = `
        <div class="modal" id="adminHelpModal" aria-hidden="true">
            <div class="modal__panel modal__panel--guide" role="dialog" aria-modal="true" aria-labelledby="adminHelpTitle">
                <button class="modal__close" data-close="adminHelpModal" aria-label="Закрыть">×</button>
                <div class="admin-guide__head">
                    <p class="modal__eyebrow">Инструкция</p>
                    <h2 class="modal__title" id="adminHelpTitle">Всё об админке простыми словами</h2>
                    <p class="admin-hint">Короткая инструкция: что где лежит, как менять сайт и что нажать, чтобы изменения увидели посетители. Хотите наглядно — нажмите «Показать все возможности» внизу.</p>
                </div>
                <div class="admin-guide__tabs" role="tablist" aria-label="Разделы инструкции">
                    <button type="button" class="admin-guide__tab is-active" data-guide-tab="start" role="tab" aria-selected="true">Быстрый старт</button>
                    <button type="button" class="admin-guide__tab" data-guide-tab="pages" role="tab" aria-selected="false">Страницы</button>
                    <button type="button" class="admin-guide__tab" data-guide-tab="edit" role="tab" aria-selected="false">Редактор</button>
                    <button type="button" class="admin-guide__tab" data-guide-tab="publish" role="tab" aria-selected="false">Публикация</button>
                    <button type="button" class="admin-guide__tab" data-guide-tab="tools" role="tab" aria-selected="false">Заявки · SEO · Медиа</button>
                    <button type="button" class="admin-guide__tab" data-guide-tab="keys" role="tab" aria-selected="false">Горячие клавиши</button>
                </div>
                <div class="admin-guide__body">
                    <div class="admin-guide__panel" data-guide-panel="start" role="tabpanel">
                        <div class="admin-guide__steps">
                            <div class="admin-guide__step"><span class="admin-guide__num">1</span><div><strong>Выберите страницу</strong><p>Вверху слева — список страниц и разделов: Главная, О себе, Родителям, Подросткам, Журнал, Отзывы, Документы, Заявки с сайта, SEO и соцсети, Медиафайлы, Публикация и настройки.</p></div></div>
                            <div class="admin-guide__step"><span class="admin-guide__num">2</span><div><strong>Меняйте контент слева</strong><p>Текст, картинки, карточки и списки. Справа сразу обновляется предпросмотр, а кнопка «Живой сайт» открывает настоящую страницу с вашими правками.</p></div></div>
                            <div class="admin-guide__step"><span class="admin-guide__num">3</span><div><strong>Сохраните черновик</strong><p>Кнопка «Сохранить черновик» или Ctrl/⌘ + S. Правки останутся в этом браузере и не потеряются при закрытии админки или вкладки.</p></div></div>
                            <div class="admin-guide__step"><span class="admin-guide__num">4</span><div><strong>Опубликуйте на сайте</strong><p>Кнопка «Опубликовать на сайте» — и изменения увидят все посетители. До публикации на сайте остаётся прежняя версия.</p></div></div>
                        </div>
                        <div class="admin-guide__note"><strong>Помните:</strong> плашка «● Не опубликовано» в шапке означает, что в черновике есть свежие правки. Кнопки «Выйти» и «Закрыть» (✕) не публикуют изменения — черновик остаётся в браузере.</div>
                    </div>
                    <div class="admin-guide__panel" data-guide-panel="pages" role="tabpanel" hidden>
                        <div class="admin-guide__cards">
                            <div class="admin-guide__card"><h4>Главная</h4><p>12 разделов: Hero, О себе, Направления, Услуги, Процесс, Навигатор (квиз), Результат, Отзывы, FAQ, Бегущая строка, Контакты, Сайт.</p></div>
                            <div class="admin-guide__card"><h4>О себе</h4><p>Заголовок, био и подход, список фактов, ценности, фотографии.</p></div>
                            <div class="admin-guide__card"><h4>Родителям и Подросткам</h4><p>Две отдельные страницы: плашка, заголовок, подзаголовок, карточки «Ситуации» и список «Памятка».</p></div>
                            <div class="admin-guide__card"><h4>Журнал</h4><p>Статьи: заголовок, дата, краткое описание, полный текст. Есть кнопки-шаблоны «Полезная статья» и «Кейс».</p></div>
                            <div class="admin-guide__card"><h4>Отзывы</h4><p>Текст страницы, принципы публикации, пустой блок и отзывы. На сайте видны только отзывы со статусом «Опубликован».</p></div>
                            <div class="admin-guide__card"><h4>Документы</h4><p>Список документов (открываются в модальном окне) и блок «Официальная информация».</p></div>
                            <div class="admin-guide__card"><h4>Заявки с сайта</h4><p>CRM: все заявки с формы — с этого браузера и с сервера.</p></div>
                            <div class="admin-guide__card"><h4>SEO и соцсети</h4><p>Заголовки и описания 7 страниц для поисковиков и соцсетей, превью в Google и в карточке соцсети.</p></div>
                            <div class="admin-guide__card"><h4>Медиафайлы</h4><p>Загрузка новых картинок и выбор из уже загруженных.</p></div>
                            <div class="admin-guide__card"><h4>Публикация и настройки</h4><p>GitHub-токен, доставка заявок, контакты, кнопки «Скачать data.json», «Импорт из JSON» и «Сбросить всё к базовым».</p></div>
                        </div>
                    </div>
                    <div class="admin-guide__panel" data-guide-panel="edit" role="tabpanel" hidden>
                        <ul class="admin-guide__list">
                            <li><strong>Поиск по сайту</strong> — поле над списком полей; ищет по всем страницам и переносит к нужному полю.</li>
                            <li><strong>Правка текста</strong> — просто печатайте: предпросмотр справа обновится сам через пару мгновений.</li>
                            <li><strong>Карточки и статьи</strong> — перетаскивайте за ☰, меняйте порядок стрелками ↑ ↓, удаляйте ✕, добавляйте кнопкой «+ Добавить…». Кнопка «Дублировать» копирует элемент.</li>
                            <li><strong>Изображения</strong> — кнопка «Выбрать из медиатеки или загрузить новое» рядом с полем картинки.</li>
                            <li><strong>Сбросить секцию</strong> — вернуть выбранный раздел или страницу к базовым значениям (с подтверждением).</li>
                            <li><strong>Отмена действий</strong> — кнопки ↶ и ↷ в шапке или Ctrl/⌘ + Z и Ctrl/⌘ + Shift + Z.</li>
                            <li><strong>На телефоне</strong> — разделы «Главной» переключаются свайпом по полям влево/вправо, а «Превью» открывается поверх экрана.</li>
                        </ul>
                    </div>
                    <div class="admin-guide__panel" data-guide-panel="publish" role="tabpanel" hidden>
                        <ul class="admin-guide__list">
                            <li><strong>Черновик</strong> хранится в этом браузере. Кнопка «Удалить черновик» в «Публикации и настройках» откатывает к опубликованной версии.</li>
                            <li><strong>Публикация</strong> обновляет data.json в GitHub через токен из «Публикации и настроек». Токен хранится только в вашем браузере и отправляется только на GitHub.</li>
                            <li><strong>История версий</strong> (в «Обзоре») — последние публикации; любую можно восстановить в черновик и затем опубликовать.</li>
                            <li><strong>Проверка сайта</strong> (в «Обзоре») — обязательные поля, форматы e-mail и ссылок, заглушки контактов, alt-тексты, доступность изображений, документов и внутренних ссылок на всех страницах.</li>
                            <li><strong>Доставка заявок</strong> — в настройках укажите «E-mail для заявок» (FormSubmit) или «Webhook» (Google Apps Script, Make и т. п.). Для загрузки заявок и отзывов с других устройств — поле «Сервер заявок» (URL, отдающий JSON).</li>
                            <li><strong>Резервная копия</strong> — «Скачать data.json», «Импорт из JSON», «Сбросить всё к базовым».</li>
                        </ul>
                    </div>
                    <div class="admin-guide__panel" data-guide-panel="tools" role="tabpanel" hidden>
                        <ul class="admin-guide__list">
                            <li><strong>Заявки:</strong> поиск, фильтры по статусу и роли, статусы «Новая / В работе / Обработана», заметка, копирование контакта, переход в Telegram/WhatsApp, экспорт CSV, «Очистить все локальные заявки».</li>
                            <li><strong>Отзывы:</strong> очередь модерации — отзывы из этого браузера и с сервера; кнопки «Опубликовать» и «Отклонить». Ответ на отзыв показывается под отзывом на сайте.</li>
                            <li><strong>SEO:</strong> для каждой из 7 страниц — Title и Description с подсказками длины, OG-заголовок и описание, картинка для соцсетей и два превью: как в Google и как в соцсетях.</li>
                            <li><strong>Медиатека:</strong> загрузка картинок в assets/images, их список и выбор в любое поле изображения.</li>
                            <li><strong>Живой сайт:</strong> настоящая страница в окне предпросмотра; переключатели «Компьютер / Планшет / Телефон» проверяют адаптив.</li>
                        </ul>
                    </div>
                    <div class="admin-guide__panel" data-guide-panel="keys" role="tabpanel" hidden>
                        <ul class="admin-guide__list">
                            <li><kbd>Ctrl/⌘ + S</kbd> — сохранить черновик</li>
                            <li><kbd>Ctrl/⌘ + Z</kbd> — отменить действие (вне поля ввода)</li>
                            <li><kbd>Ctrl/⌘ + Shift + Z</kbd> — вернуть действие</li>
                            <li><kbd>Ctrl/⌘ + Shift + P</kbd> — включить/выключить живой сайт</li>
                            <li><kbd>?</kbd> — эта инструкция</li>
                            <li><kbd>Esc</kbd> — закрыть окно или справку</li>
                            <li><kbd>Ctrl + Shift + A</kbd> — открыть вход в админку с любой страницы</li>
                            <li><kbd>←</kbd> и <kbd>→</kbd> — листать шаги тура «Все возможности»</li>
                        </ul>
                    </div>
                </div>
                <div class="admin-guide__foot">
                    <button type="button" class="btn btn--primary admin-tool-btn admin-guide__foot-tour" id="adminGuideTourBtn">✦ Показать все возможности</button>
                    <span class="admin-guide__foot-note">Тур покажет, где что находится — за пару минут.</span>
                    <button type="button" class="btn btn--ghost admin-tool-btn" data-close="adminHelpModal">Понятно, всё ясно</button>
                </div>
            </div>
        </div>`;
    const tourHtml = `
        <div class="admin-tour" id="adminTour" aria-hidden="true">
            <div class="admin-tour__block"></div>
            <div class="admin-tour__spot" id="adminTourSpot"></div>
            <div class="admin-tour__tip" id="adminTourTip" role="dialog" aria-live="polite" aria-label="Экскурсия по админке">
                <div class="admin-tour__top">
                    <span class="admin-tour__count" id="adminTourStep"></span>
                    <div class="admin-tour__dots" id="adminTourDots" aria-hidden="true"></div>
                </div>
                <h3 class="admin-tour__title" id="adminTourTitle"></h3>
                <p class="admin-tour__text" id="adminTourText"></p>
                <div class="admin-tour__actions">
                    <button type="button" class="admin-tour__skip" id="adminTourSkip">Пропустить</button>
                    <div class="admin-tour__nav">
                        <button type="button" class="btn btn--ghost admin-tool-btn" id="adminTourPrev">← Назад</button>
                        <button type="button" class="btn btn--primary admin-tool-btn" id="adminTourNext">Далее →</button>
                    </div>
                </div>
            </div>
        </div>`;
    const mediaModalHtml = `
        <div class="modal" id="adminMediaModal" aria-hidden="true">
            <div class="modal__panel modal__panel--wide" role="dialog" aria-modal="true" aria-labelledby="adminMediaTitle" style="max-width:820px;">
                <button class="modal__close" data-close="adminMediaModal" aria-label="Закрыть">×</button>
                <p class="modal__eyebrow">Медиафайлы</p>
                <h2 class="modal__title" id="adminMediaTitle">Выбор изображения</h2>
                <div id="adminMediaPickerBody"></div>
            </div>
        </div>`;
    const publishModalHtml = `
        <div class="modal" id="adminPublishModal" aria-hidden="true">
            <div class="modal__panel modal__panel--publish" role="dialog" aria-modal="true" aria-labelledby="adminPublishTitle">
                <button class="modal__close" data-close="adminPublishModal" aria-label="Закрыть">×</button>
                <p class="modal__eyebrow">Публикация</p>
                <h2 class="modal__title" id="adminPublishTitle">Что изменится на сайте</h2>
                <div class="admin-pubdiff" id="adminPublishDiff"></div>
                <p class="admin-hint">Файл data.json обновится в GitHub, и через 1–2 минуты новую версию увидят все посетители.</p>
                <div class="admin-pubdiff__actions">
                    <button type="button" class="btn btn--ghost admin-tool-btn" id="adminPublishCancel">Отмена</button>
                    <button type="button" class="btn btn--primary admin-tool-btn admin-tool-btn--save" id="adminPublishConfirm">Опубликовать на сайте</button>
                </div>
            </div>
        </div>`;
    const preTrigger = document.getElementById('adminTrigger');
    if (preTrigger) preTrigger.remove();
    document.body.insertAdjacentHTML('beforeend', ui + helpModalHtml + tourHtml + publishModalHtml + mediaModalHtml);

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
    let requestRole = 'all';
    let siteCheckResults = null;
    let siteCheckRunning = false;
    let statsRange = '7d';
    let statsData = null;
    let statsLoading = false;
    let statsError = '';
    let statsFetchedAt = 0;
    let statsAutoRequested = false;
    let mediaFiles = [];
    let mediaUploading = false;
    let mediaPickTarget = '';
    let inboxItems = [];
    let inboxFetchedAt = null;
    let liveWidth = 'desktop';
    let seoPage = 'index';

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
                const vers = readVersions();
                if (!vers.length || Date.now() - vers[0].ts > 120000) pushVersion('Автосохранение');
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
            pushVersion('Черновик сохранён');
            window.ObrazToast && window.ObrazToast.show('Черновик сохранён в этом браузере');
        } else {
            removeDraft();
            draftSavedAt = null;
            window.ObrazToast && window.ObrazToast.show('Изменений нет — черновик пуст');
        }
        updateStatus();
        if (currentPage === 'overview') renderEditor();
    };

    const applyTriggerVisibility = () => {
        const trig = document.getElementById('adminTrigger');
        if (trig) trig.style.display = localStorage.getItem(HIDE_TRIGGER_KEY) === '1' ? 'none' : '';
    };

    const openPinModal = () => {
        const first = !hasPin();
        loginForm.reset();
        loginError.classList.remove('is-visible');
        const rep = document.getElementById('pinRepeatWrap');
        const resetWrap = document.getElementById('pinResetWrap');
        const repeatInput = document.getElementById('adminPinRepeat');
        const hint = document.getElementById('loginHint');
        const submitBtn = document.getElementById('loginSubmit');
        if (rep) rep.style.display = first ? '' : 'none';
        if (repeatInput) repeatInput.required = first;
        if (resetWrap) resetWrap.style.display = first ? 'none' : '';
        if (hint) hint.textContent = first
            ? 'Первый вход: придумайте PIN-код (4–12 цифр). Он хранится только в этом браузере в виде хэша — старый пароль больше не используется.'
            : 'Введите PIN-код, чтобы открыть админку.';
        if (submitBtn) submitBtn.textContent = first ? 'Создать PIN и войти' : 'Войти';
        loginModal.classList.add('is-open');
        setTimeout(() => { const el = document.getElementById('adminPin'); if (el) el.focus(); }, 60);
    };

    const openAdminFromUI = () => {
        if (hasSession()) openAdmin();
        else openPinModal();
    };

    const openAdminDeepLink = () => {
        const qp = new URLSearchParams(location.search);
        const wants = qp.has('edit') || qp.get('admin') === '1';
        if (!wants) return;
        const pageParam = qp.get('page');
        const hash = (location.hash || '').replace(/^#/, '');
        if (pageParam && PAGE_FILES[pageParam]) {
            pageSelect.value = pageParam;
            currentPage = pageParam;
            currentSection = pageParam === 'index' ? 'hero' : pageParam;
        } else if (hash) {
            if (hash === 'services' || hash === 'hero' || hash === 'about' || hash === 'directions' || hash === 'faq' || hash === 'contact' || hash === 'reviews') {
                pageSelect.value = 'index';
                currentPage = 'index';
                currentSection = hash === 'reviews' ? 'reviews' : hash;
            }
        }
        if (hasSession()) openAdmin();
        else openPinModal();
    };

    const PAGE_FILES = { index: 'index.html', about: 'about.html', parents: 'parents.html', teens: 'teens.html', journal: 'journal.html', reviews: 'reviews.html', documents: 'documents.html' };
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

    // ===== «Что изменится» перед публикацией =====
    const PUBLISH_GROUPS = {
        site: 'Сайт и контакты', hero: 'Главная · Hero', about: 'Главная · О себе', audience: 'Главная · Кому помогаю',
        guarantees: 'Главная · Что вы получите', directions: 'Главная · Направления', services: 'Главная · Услуги',
        process: 'Главная · Процесс', quiz: 'Главная · Навигатор', result: 'Главная · Результат', events: 'Главная · События', faq: 'Главная · FAQ',
        marquee: 'Главная · Бегущая строка', contact: 'Главная · Контакты', aboutPage: 'Страница «О себе»',
        parentsPage: 'Страница «Родителям»', teensPage: 'Страница «Подросткам»', journalPage: 'Страница «Журнал»',
        reviewsPage: 'Страница «Отзывы»', documentsPage: 'Страница «Документы»', seo: 'SEO и соцсети'
    };
    const shortVal = (v) => {
        if (v == null) return '—';
        if (typeof v === 'object') {
            if (Array.isArray(v)) return 'элементов: ' + v.length;
            return 'блок';
        }
        let str = String(v).replace(/\s+/g, ' ').trim();
        if (str.length > 46) str = str.slice(0, 44) + '…';
        const quoted = /^[«"'].*[»"']$/.test(str);
        return quoted ? str : '«' + str + '»';
    };
    const FIELD_LABELS = {
        title: 'заголовок', text: 'текст', subtitle: 'подзаголовок', description: 'описание', excerpt: 'краткое описание',
        body: 'полный текст', q: 'вопрос', a: 'ответ', name: 'имя', role: 'роль', date: 'дата', file: 'ссылка',
        email: 'e-mail', telegram: 'Telegram', whatsapp: 'WhatsApp', value: 'значение', label: 'подпись',
        num: 'число', alt: 'alt-текст', photo: 'фото', photoAlt: 'alt фото', cover: 'обложка', link: 'ссылка',
        items: 'элементы', cards: 'карточки', steps: 'шаги', list: 'список', photos: 'фото', values: 'ценности',
        docs: 'документы', questions: 'вопросы', ogImage: 'картинка для соцсетей', ogTitle: 'OG-заголовок', ogDescription: 'OG-описание',
        events: 'события', certificates: 'сертификаты', certificate: 'сертификат', issuer: 'кто выдал', year: 'год',
        image: 'изображение', format: 'формат', duration: 'длительность', price: 'стоимость', ctaLabel: 'текст кнопки',
        certificatesEyebrow: 'сертификаты — плашка', certificatesTitle: 'сертификаты — заголовок', certificatesText: 'сертификаты — текст',
        emptyText: 'текст пустого блока'
    };
    const humanPath = (rest) => {
        const parts = String(rest || '').split('.').filter(Boolean);
        if (!parts.length) return '';
        return parts.map((seg) => {
            if (/^\d+$/.test(seg)) return String(Number(seg) + 1);
            return FIELD_LABELS[seg] || seg;
        }).join(' · ');
    };
    const collectDiff = (a, b, path, out) => {
        if (a === b) return;
        const objA = a && typeof a === 'object';
        const objB = b && typeof b === 'object';
        if (objA && objB && Array.isArray(a) === Array.isArray(b)) {
            const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
            keys.forEach(k => collectDiff(a[k], b[k], path ? path + '.' + k : k, out));
            return;
        }
        out.push({ path, before: a, after: b });
    };
    const buildPublishDiff = () => {
        let before = {};
        try { before = JSON.parse(publishedBaseline) || {}; } catch (e) { before = {}; }
        const after = stripMeta(adminData || {});
        const changes = [];
        collectDiff(before, after, '', changes);
        const groups = {};
        changes.forEach(c => {
            const top = (c.path || '').split('.')[0] || 'site';
            const label = PUBLISH_GROUPS[top] || top;
            if (!groups[label]) groups[label] = [];
            const rest = (c.path || '').split('.').slice(1).join('.') || 'значение';
            const human = humanPath(rest);
            let line;
            if (Array.isArray(c.before) || Array.isArray(c.after)) {
                const n1 = Array.isArray(c.before) ? c.before.length : 0;
                const n2 = Array.isArray(c.after) ? c.after.length : 0;
                const baseOnly = ['items', 'docs', 'values', 'photos', 'questions', 'steps', 'list', 'cards'].includes(rest);
                line = (baseOnly ? '' : human + ': ') + 'было ' + n1 + ' → стало ' + n2;
            } else {
                line = (human ? human + ': ' : '') + shortVal(c.before) + ' → ' + shortVal(c.after);
            }
            if (groups[label].length < 8) groups[label].push(line);
        });
        return { total: changes.length, groups };
    };
    const renderPublishDiffHtml = () => {
        const { total, groups } = buildPublishDiff();
        if (!total) return '<p class="admin-pubdiff__empty">Изменений нет — данные совпадают с опубликованной версией.</p>';
        const rows = Object.keys(groups).map(label => `
            <div class="admin-pubdiff__group">
                <strong>${esc(label)}</strong>
                <ul>${groups[label].map(x => `<li>${esc(x)}</li>`).join('')}</ul>
            </div>`).join('');
        return `<div class="admin-pubdiff__total">Изменений: <strong>${total}</strong></div><div class="admin-pubdiff__list">${rows}</div>`;
    };
    const askPublishConfirm = () => new Promise((resolve) => {
        const modal = document.getElementById('adminPublishModal');
        const body = document.getElementById('adminPublishDiff');
        if (!modal || !body) { resolve(confirm('Опубликовать изменения на сайте?')); return; }
        body.innerHTML = renderPublishDiffHtml();
        modal.classList.add('is-open');
        modal.setAttribute('aria-hidden', 'false');
        let done = false;
        const finish = (val) => {
            if (done) return;
            done = true;
            modal.classList.remove('is-open');
            modal.setAttribute('aria-hidden', 'true');
            document.removeEventListener('keydown', onKey);
            resolve(val);
        };
        const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); finish(false); } };
        document.addEventListener('keydown', onKey);
        const okBtn = document.getElementById('adminPublishConfirm');
        const cancelBtn = document.getElementById('adminPublishCancel');
        const closeBtn = modal.querySelector('.modal__close');
        if (okBtn) okBtn.addEventListener('click', () => finish(true), { once: true });
        if (cancelBtn) cancelBtn.addEventListener('click', () => finish(false), { once: true });
        if (closeBtn) closeBtn.addEventListener('click', () => finish(false), { once: true });
        modal.addEventListener('click', (e) => { if (e.target === modal) finish(false); }, { once: true });
        setTimeout(() => { try { if (okBtn) okBtn.focus(); } catch (e) {} }, 60);
    });

    const publishNow = async (opts) => {
        if (publishing) return false;
        const auto = !!(opts && opts.auto);
        readSettingsForm();
        const cfg = readPubConfig();
        const token = String(cfg.token || '').trim();
        if (!token) {
            if (auto) return false;
            window.ObrazToast && window.ObrazToast.show('Сначала укажите GitHub-токен в разделе «Публикация и настройки»');
            pageSelect.value = 'settings';
            currentPage = 'settings';
            currentSection = 'settings';
            updateUI();
            return false;
        }
        const problems = validateRequired();
        if (problems > 0) return false;
        if (!auto) {
            if (!dirtyNow()) {
                if (!confirm('Вы не вносили новых изменений. Всё равно переопубликовать текущую версию data.json?')) return false;
            } else {
                const ok = await askPublishConfirm();
                if (!ok) return false;
            }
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
            pushVersion('Опубликовано на сайте');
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
        const rem = document.getElementById('pubRememberToken');
        if (rem) cfg.rememberToken = !!rem.checked;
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

        // Чистим старую сессию (до перехода на PIN-вход)
        try { localStorage.removeItem(LEGACY_SESSION_KEY); } catch (e) {}

        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            loginError.classList.remove('is-visible');
            const fd = new FormData(loginForm);
            const pin = String(fd.get('pin') || '').trim();
            const remember = !!fd.get('remember');
            const lockedLeft = pinGuardLeft();
            if (lockedLeft > 0) {
                loginError.textContent = 'Слишком много попыток. Попробуйте снова через ' + lockedLeft + ' сек.';
                loginError.classList.add('is-visible');
                return;
            }
            if (!/^\d{4,12}$/.test(pin)) {
                loginError.textContent = 'PIN-код должен состоять из 4–12 цифр.';
                loginError.classList.add('is-visible');
                return;
            }
            if (!hasPin()) {
                const repeat = String(fd.get('pinRepeat') || '').trim();
                if (repeat !== pin) {
                    loginError.textContent = 'PIN-коды не совпадают.';
                    loginError.classList.add('is-visible');
                    return;
                }
                try { await savePin(pin); } catch (err) {
                    loginError.textContent = 'Не удалось сохранить PIN в браузере.';
                    loginError.classList.add('is-visible');
                    return;
                }
                setSession(remember);
                loginModal.classList.remove('is-open');
                openAdmin();
            } else {
                const ok = await verifyPin(pin);
                if (!ok) {
                    const g = registerPinFail();
                    const left = g.until && g.until > Date.now() ? Math.ceil((g.until - Date.now()) / 1000) : 0;
                    loginError.textContent = left > 0
                        ? 'Неверный PIN-код. Слишком много попыток — повторите через ' + left + ' сек.'
                        : 'Неверный PIN-код.';
                    loginError.classList.add('is-visible');
                    return;
                }
                resetPinGuard();
                setSession(remember);
                loginModal.classList.remove('is-open');
                openAdmin();
            }
        });

        const pinResetBtn = document.getElementById('pinResetBtn');
        if (pinResetBtn) pinResetBtn.addEventListener('click', () => {
            if (!confirm('Сбросить PIN-код? После этого нужно будет придумать новый PIN. Данные черновика и настройки сохранятся.')) return;
            localStorage.removeItem(PIN_KEY);
            clearSession();
            openPinModal();
        });

        document.getElementById('adminLogout').addEventListener('click', () => {
            if (dirtyNow()) {
                saveDraftNow();
                if (!confirm('Неопубликованные изменения сохранены в черновик. Выйти из админки?')) return;
            }
            if (tourActive) endTour(false);
            if (livePreviewOn) closeLivePreview();
            clearSession();
            adminModal.classList.remove('is-open');
            document.body.style.overflow = '';
            syncDocumentTitle();
        });

        document.getElementById('adminClose').addEventListener('click', () => {
            if (tourActive) endTour(false);
            if (livePreviewOn) closeLivePreview();
            adminModal.classList.remove('is-open');
            document.body.style.overflow = '';
            syncDocumentTitle();
            const preview = previewPanelEl();
            if (preview) preview.classList.remove('is-overlay');
            syncPreviewLabels();
            if (dirtyNow()) {
                scheduleDraftSave();
                window.ObrazToast && window.ObrazToast.show('Черновик сохранён — правки не потеряются');
            }
        });

        document.getElementById('adminTrigger').addEventListener('click', openAdminFromUI);
        applyTriggerVisibility();

        const helpModal = document.getElementById('adminHelpModal');
        const switchGuideTab = (name) => {
            if (!helpModal) return;
            helpModal.querySelectorAll('[data-guide-tab]').forEach(b => {
                const on = b.dataset.guideTab === name;
                b.classList.toggle('is-active', on);
                b.setAttribute('aria-selected', on ? 'true' : 'false');
            });
            helpModal.querySelectorAll('[data-guide-panel]').forEach(pn => { pn.hidden = pn.dataset.guidePanel !== name; });
        };
        const openHelp = () => {
            if (!helpModal) return;
            switchGuideTab('start');
            helpModal.classList.add('is-open');
            helpModal.setAttribute('aria-hidden', 'false');
        };
        const closeHelp = () => {
            if (!helpModal) return;
            helpModal.classList.remove('is-open');
            helpModal.setAttribute('aria-hidden', 'true');
        };
        const helpBtn = document.getElementById('adminHelpBtn');
        if (helpBtn) helpBtn.addEventListener('click', openHelp);
        document.querySelectorAll('[data-close="adminHelpModal"]').forEach(b => b.addEventListener('click', closeHelp));
        if (helpModal) {
            helpModal.addEventListener('click', (e) => { if (e.target === helpModal) closeHelp(); });
            helpModal.addEventListener('click', (e) => {
                const tab = e.target instanceof Element ? e.target.closest('[data-guide-tab]') : null;
                if (tab) switchGuideTab(tab.dataset.guideTab);
            });
        }

        // ===== ТУР «ВСЕ ВОЗМОЖНОСТИ» =====
        const tourEl = document.getElementById('adminTour');
        const tourSpot = document.getElementById('adminTourSpot');
        const tourTip = document.getElementById('adminTourTip');
        const tourStepEl = document.getElementById('adminTourStep');
        const tourTitleEl = document.getElementById('adminTourTitle');
        const tourTextEl = document.getElementById('adminTourText');
        const tourDotsEl = document.getElementById('adminTourDots');
        const tourPrevBtn = document.getElementById('adminTourPrev');
        const tourNextBtn = document.getElementById('adminTourNext');
        const tourSkipBtn = document.getElementById('adminTourSkip');
        let tourActive = false;
        let tourIdx = 0;
        let tourToken = 0;
        let tourPrevState = null;

        const TOUR_STEPS = [
            { center: true, title: 'Знакомьтесь: админка', text: 'Сейчас покажу всё, что здесь есть. Листайте кнопками «Назад» / «Далее», стрелками ← → на клавиатуре или нажмите «Пропустить».' },
            { target: '#adminPageSelect', place: 'bottom', title: 'Выбор страницы', text: 'Вверху выбирается, что редактируем: Главная, О себе, Родителям, Подросткам, Журнал, Отзывы, Документы, Заявки с сайта, SEO и соцсети, Медиафайлы, Публикация и настройки.' },
            { target: '#adminStatusText', place: 'bottom', title: 'Статус и версия', text: 'Подсказка, что выбрано, когда сайт обновлялся в последний раз и сохранён ли черновик. Плашка «● Не опубликовано» загорается, когда есть свежие правки.' },
            { target: '#adminUndoBtn', place: 'bottom', title: 'Отмена и возврат', text: 'Стрелки ↶ и ↷ отменяют и возвращают действия. Работают и горячие клавиши Ctrl/⌘ + Z и Ctrl/⌘ + Shift + Z.' },
            { target: '#adminSaveBtn', place: 'bottom', title: 'Сохранить черновик', text: 'Сохраняет правки в этом браузере. Черновик не теряется при закрытии админки или вкладки — можно спокойно вернуться позже.' },
            { target: '#adminPublishBtn', place: 'bottom', title: 'Опубликовать на сайте', text: 'Главная кнопка: отправляет изменения на сайт, и их видят все посетители. Перед отправкой админка спросит подтверждение.' },
            { target: '#adminTourBtn', place: 'bottom', title: 'Кнопка «Все возможности»', text: 'Этот тур всегда можно запустить заново этой кнопкой. А кнопка «?» рядом открывает подробную инструкцию и горячие клавиши.' },
            { page: 'index', target: '.admin-tabs', place: 'bottom', title: 'Разделы страницы', text: 'У «Главной» 12 разделов: Hero, О себе, Направления, Услуги, Процесс, Навигатор (квиз), Результат, Отзывы, FAQ, Бегущая строка, Контакты, Сайт. На телефоне они переключаются свайпом влево/вправо.' },
            { page: 'index', target: '#adminSearchRow', place: 'bottom', title: 'Поиск по всему сайту', text: 'Введите слово — админка найдёт поля на всех страницах и перенесёт к нужному месту. Очень экономит время.' },
            { page: 'index', target: '.admin-editor', place: 'right', title: 'Редактор', text: 'Слева — поля. Карточки двигаются за ☰, меняются стрелками ↑ ↓, удаляются ✕ и добавляются кнопкой «+ Добавить…». «Дублировать» копирует элемент, «Сбросить секцию» возвращает раздел к базовым данным.' },
            { target: '#adminPreviewToggle', place: 'bottom', title: 'Предпросмотр', text: 'Справа сразу видно, как выглядит результат. На телефоне кнопка «Превью» открывает его поверх экрана.' },
            { target: '#adminLivePreviewBtn', place: 'bottom', title: 'Живой сайт', text: 'Показывает настоящую страницу с вашими правками. В живом просмотре появляется переключатель «Компьютер / Планшет / Телефон» — удобно проверять мобильную версию.' },
            { page: 'overview', target: '.admin-editor', place: 'right', title: 'Обзор', text: 'Сводка: предупреждения (заглушки контактов, доставка заявок), кнопка «Проверить сайт» — проверяет обязательные поля, ссылки, документы, alt-тексты — и История версий, откуда любую прошлую версию можно вернуть в черновик.' },
            { page: 'parents', target: '.admin-editor', place: 'right', title: 'Страницы «Родителям» и «Подросткам»', text: 'Их контент правится так же: плашка, заголовок, подзаголовок, карточки «Ситуации» и список «Памятка».' },
            { page: 'reviews', target: '.admin-editor', place: 'right', title: 'Отзывы и модерация', text: 'Очередь модерации: опубликовать или отклонить отзыв с этого браузера и с сервера. Можно добавить ответ — он покажется под отзывом на сайте — и управлять принципами публикации.' },
            { page: 'requests', target: '.admin-editor', place: 'right', title: 'Заявки с сайта', text: 'CRM: поиск, фильтры по статусу и роли, заметки, экспорт в CSV, копирование контакта, переход в Telegram/WhatsApp. Кнопка «Загрузить с сервера» подтягивает заявки с других устройств.' },
            { page: 'seo', target: '.admin-editor', place: 'right', title: 'SEO и соцсети', text: 'Для каждой из 7 страниц — Title и Description для поисковиков, подсказки по длине, OG-поля для соцсетей и превью: как увидят в Google и в карточке соцсети.' },
            { page: 'media', target: '.admin-editor', place: 'right', title: 'Медиатека', text: 'Загрузка новых картинок и выбор из уже загруженных. Выбранное изображение сразу подставляется в нужное поле.' },
            { page: 'settings', target: '.admin-editor', place: 'right', title: 'Публикация и настройки', text: 'Токен GitHub для публикации, доставка заявок (e-mail или webhook), контакты, кнопки «Скачать data.json», «Импорт из JSON» и «Сбросить всё к базовым».' },
            { center: true, title: 'Это всё!', text: 'Теперь вы знаете все возможности админки. Нажмите «Показать все возможности» вверху в любой момент, чтобы пройти тур заново, а «?» откроет инструкцию.' }
        ];

        const tourTargetOf = (step) => {
            if (!step || !step.target) return null;
            const el = document.querySelector(step.target);
            if (!el) return null;
            const r = el.getBoundingClientRect();
            if (r.width < 2 || r.height < 2) return null;
            const cs = getComputedStyle(el);
            if (cs.visibility === 'hidden' || cs.display === 'none') return null;
            return el;
        };

        const tourPosition = () => {
            if (!tourActive || !tourTip) return;
            const step = TOUR_STEPS[tourIdx];
            const target = tourTargetOf(step);
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const tipW = Math.min(380, vw - 24);
            tourTip.style.width = tipW + 'px';
            const th = tourTip.offsetHeight || 210;
            if (!target) {
                tourSpot.style.opacity = '0';
                tourTip.style.left = Math.round((vw - tipW) / 2) + 'px';
                tourTip.style.top = Math.max(12, Math.round((vh - th) / 2)) + 'px';
                return;
            }
            const r = target.getBoundingClientRect();
            const pad = 8;
            tourSpot.style.opacity = '1';
            tourSpot.style.left = Math.max(4, r.left - pad) + 'px';
            tourSpot.style.top = Math.max(4, r.top - pad) + 'px';
            tourSpot.style.width = Math.min(vw - 8, r.width + pad * 2) + 'px';
            tourSpot.style.height = Math.min(vh - 8, r.height + pad * 2) + 'px';
            let left, top;
            const spaceRight = vw - r.right;
            const spaceLeft = r.left;
            if (step.place === 'right' && spaceRight > tipW + 24) {
                left = r.right + 16;
                top = Math.max(12, Math.min(vh - th - 12, r.top + 48));
            } else if (step.place === 'left' && spaceLeft > tipW + 24) {
                left = r.left - tipW - 16;
                top = Math.max(12, Math.min(vh - th - 12, r.top + 48));
            } else {
                const below = r.bottom + 14;
                const above = r.top - th - 14;
                if (below + th <= vh - 10) top = below;
                else if (above >= 10) top = above;
                else top = Math.max(12, Math.min(vh - th - 12, (vh - th) / 2));
                left = r.left + r.width / 2 - tipW / 2;
            }
            left = Math.max(12, Math.min(vw - tipW - 12, left));
            tourTip.style.left = Math.round(left) + 'px';
            tourTip.style.top = Math.round(top) + 'px';
        };

        const tourRenderStep = (token) => {
            const step = TOUR_STEPS[tourIdx];
            if (!step || token !== tourToken) return;
            if (tourStepEl) tourStepEl.textContent = 'Шаг ' + (tourIdx + 1) + ' из ' + TOUR_STEPS.length;
            if (tourTitleEl) tourTitleEl.textContent = step.title;
            if (tourTextEl) tourTextEl.textContent = step.text;
            if (tourDotsEl) tourDotsEl.innerHTML = TOUR_STEPS.map((_, i) => '<span class="admin-tour__dot' + (i === tourIdx ? ' is-active' : (i < tourIdx ? ' is-done' : '')) + '"></span>').join('');
            if (tourPrevBtn) tourPrevBtn.disabled = tourIdx === 0;
            if (tourNextBtn) tourNextBtn.textContent = tourIdx === TOUR_STEPS.length - 1 ? 'Готово ✓' : 'Далее →';
            const target = tourTargetOf(step);
            if (target && step.target !== '.admin-editor' && step.target !== '#adminFormContainer' && target.scrollIntoView) {
                try { target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' }); } catch (e) {}
            }
            tourPosition();
            requestAnimationFrame(() => { if (token === tourToken) tourPosition(); });
            setTimeout(() => { if (token === tourToken) tourPosition(); }, 340);
        };

        const tourShow = (idx) => {
            tourIdx = Math.max(0, Math.min(TOUR_STEPS.length - 1, idx));
            const token = ++tourToken;
            const step = TOUR_STEPS[tourIdx];
            if (step.page && pageSelect.value !== step.page) {
                pageSelect.value = step.page;
                pageSelect.dispatchEvent(new Event('change'));
                setTimeout(() => tourRenderStep(token), 170);
            } else {
                tourRenderStep(token);
            }
        };

        const tourNext = () => {
            if (!tourActive) return;
            if (tourIdx >= TOUR_STEPS.length - 1) endTour(true);
            else tourShow(tourIdx + 1);
        };
        const tourPrevStep = () => { if (tourActive && tourIdx > 0) tourShow(tourIdx - 1); };

        const endTour = (completed) => {
            if (!tourActive) return;
            tourActive = false;
            tourToken++;
            if (tourEl) { tourEl.classList.remove('is-open'); tourEl.setAttribute('aria-hidden', 'true'); }
            if (tourSpot) tourSpot.style.opacity = '0';
            adminModal.classList.remove('is-touring');
            const prev = tourPrevState;
            tourPrevState = null;
            if (prev) {
                if (currentPage !== prev.page) {
                    pageSelect.value = prev.page;
                    pageSelect.dispatchEvent(new Event('change'));
                }
                if (prev.page === 'index' && prev.section && currentSection !== prev.section) {
                    currentSection = prev.section;
                    updateUI();
                }
            }
            if (completed) window.ObrazToast && window.ObrazToast.show('Тур завершён — теперь вы знаете все возможности админки');
        };

        const startTour = () => {
            if (tourActive || !tourEl) return;
            closeHelp();
            tourPrevState = { page: currentPage, section: currentSection };
            tourActive = true;
            tourEl.classList.add('is-open');
            tourEl.setAttribute('aria-hidden', 'false');
            adminModal.classList.add('is-touring');
            tourShow(0);
        };

        const tourBtn = document.getElementById('adminTourBtn');
        if (tourBtn) tourBtn.addEventListener('click', startTour);
        const guideTourBtn = document.getElementById('adminGuideTourBtn');
        if (guideTourBtn) guideTourBtn.addEventListener('click', startTour);
        if (tourPrevBtn) tourPrevBtn.addEventListener('click', tourPrevStep);
        if (tourNextBtn) tourNextBtn.addEventListener('click', tourNext);
        if (tourSkipBtn) tourSkipBtn.addEventListener('click', () => endTour(false));
        window.addEventListener('resize', () => { if (tourActive) tourPosition(); }, { passive: true });
        window.addEventListener('scroll', () => { if (tourActive) tourPosition(); }, { passive: true, capture: true });

        // Выход по клику на фон у модалки входа
        loginModal.addEventListener('click', (e) => { if (e.target === loginModal) loginModal.classList.remove('is-open'); });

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
            const preview = previewPanelEl();
            setPreviewOverlay(!(preview && preview.classList.contains('is-overlay')));
        });
        const mobilePreviewBtn = document.getElementById('adminMobilePreviewBtn');
        if (mobilePreviewBtn) mobilePreviewBtn.addEventListener('click', () => setPreviewOverlay(true));

        // Мобильное меню «•••»: вторичные действия шапки
        const moreBtnEl = document.getElementById('adminMoreBtn');
        const moreMenuEl = document.getElementById('adminMore');
        const setMoreOpen = (open) => {
            if (!moreBtnEl || !moreMenuEl) return;
            moreMenuEl.classList.toggle('is-open', open);
            moreBtnEl.setAttribute('aria-expanded', open ? 'true' : 'false');
        };
        if (moreBtnEl && moreMenuEl) {
            moreBtnEl.addEventListener('click', (e) => {
                e.stopPropagation();
                setMoreOpen(!moreMenuEl.classList.contains('is-open'));
            });
            moreMenuEl.addEventListener('click', (e) => {
                if (e.target instanceof Element && e.target.closest('button')) setMoreOpen(false);
            });
            document.addEventListener('click', (e) => {
                if (!moreMenuEl.classList.contains('is-open')) return;
                if (moreMenuEl.contains(e.target) || moreBtnEl.contains(e.target)) return;
                setMoreOpen(false);
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && moreMenuEl.classList.contains('is-open')) setMoreOpen(false);
            });
        }

        document.getElementById('adminLivePreviewBtn').addEventListener('click', toggleLivePreview);

        document.getElementById('adminOpenPage').addEventListener('click', () => {
            const file = PAGE_FILES[currentPage] || (currentPage === 'index' ? 'index.html' : '');
            if (file && currentPage !== 'overview' && currentPage !== 'settings' && currentPage !== 'requests') window.open(file, '_blank');
            else window.open(SITE_URL, '_blank');
        });

        if (undoBtn) undoBtn.addEventListener('click', doUndo);
        if (redoBtn) redoBtn.addEventListener('click', doRedo);

        // Свайп влево/вправо по полям главной переключает разделы (мобильная админка)
        let swipeStart = null;
        formContainer.addEventListener('touchstart', (e) => {
            if (currentPage !== 'index' || !e.touches || !e.touches[0]) return;
            if (e.target instanceof Element && e.target.closest('input, textarea, select, button, a')) { swipeStart = null; return; }
            swipeStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }, { passive: true });
        formContainer.addEventListener('touchend', (e) => {
            if (!swipeStart || !e.changedTouches || !e.changedTouches[0]) return;
            const dx = e.changedTouches[0].clientX - swipeStart.x;
            const dy = e.changedTouches[0].clientY - swipeStart.y;
            swipeStart = null;
            if (Math.abs(dx) < 70 || Math.abs(dy) > 60) return;
            const tabs = Array.from(formContainer.querySelectorAll('.admin-tab'));
            const idx = tabs.findIndex(b => b.classList.contains('is-active'));
            if (idx < 0) return;
            const next = dx < 0 ? idx + 1 : idx - 1;
            if (next >= 0 && next < tabs.length) tabs[next].click();
        }, { passive: true });

        if (searchInput) {
            searchInput.addEventListener('input', () => {
                applyFieldFilter();
                renderGlobalSearch(searchInput.value);
            });
        }
        if (searchClear) searchClear.addEventListener('click', () => {
            if (searchInput) searchInput.value = '';
            applyFieldFilter();
            renderGlobalSearch('');
        });

        const globalResults = document.getElementById('adminGlobalResults');
        if (globalResults) globalResults.addEventListener('click', (e) => {
            const btn = e.target instanceof Element ? e.target.closest('[data-gs-page]') : null;
            if (!btn) return;
            jumpToSearchResult(btn.dataset.gsPage, btn.dataset.gsSection, btn.dataset.gsPath);
        });

        // Ширина живого предпросмотра
        const widthSwitch = document.getElementById('adminWidthSwitch');
        if (widthSwitch) widthSwitch.addEventListener('click', (e) => {
            const btn = e.target instanceof Element ? e.target.closest('[data-live-width]') : null;
            if (!btn) return;
            applyLiveWidth(btn.dataset.liveWidth);
        });

        // Модалка выбора изображения: клик по фону
        const mediaModal = document.getElementById('adminMediaModal');
        if (mediaModal) mediaModal.addEventListener('click', (e) => { if (e.target === mediaModal) closeMediaPicker(); });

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
                if (livePreviewOn) {
                    const url = livePreviewUrl();
                    if (url && liveFrame) liveFrame.src = url;
                    else if (!url) closeLivePreview();
                }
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
            if (t.closest('[data-inbox-copy]')) {
                const key = t.closest('[data-inbox-copy]').dataset.inboxCopy;
                const item = inboxItems.find(x => x._key === key);
                const val = item ? (item.contact || '') : '';
                const done = () => window.ObrazToast && window.ObrazToast.show('Контакт скопирован');
                if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(val).then(done, () => {});
                return;
            }
            if (t.closest('#adminReqExport')) {
                exportRequestsCsv();
                return;
            }
            if (t.closest('[data-pub-action="site-check"]')) { runSiteCheck(); return; }
            if (t.closest('[data-pub-action="copy-script"]')) { copyAppsScriptSnippet(); return; }
            if (t.closest('[data-pub-action="fetch-inbox"]')) { fetchInbox(); return; }
            if (t.closest('[data-stats-action="save-token"]')) { saveStatsToken(); renderEditor(); return; }
            if (t.closest('[data-stats-action="load"]')) { loadStats(); return; }
            if (t.closest('[data-stats-action="download"]')) { downloadStatsJson(); return; }
            const statsRangeBtn = t.closest('[data-stats-range]');
            if (statsRangeBtn) { statsRange = statsRangeBtn.dataset.statsRange; loadStats(); return; }
            if (t.closest('[data-version-restore]')) {
                const idx = Number(t.closest('[data-version-restore]').dataset.versionRestore);
                restoreVersion(idx);
                return;
            }
            if (t.closest('[data-open-media]')) {
                openMediaPicker(t.closest('[data-open-media]').dataset.openMedia);
                return;
            }
            if (t.closest('[data-media-action="refresh"]')) { /* обрабатывается bindMediaControls */ }
            if (t.closest('[data-review-set]')) {
                const b = t.closest('[data-review-set]');
                const i = Number(b.dataset.reviewIdx);
                const val = b.dataset.reviewSet;
                const arr = (adminData.reviewsPage && adminData.reviewsPage.items) || [];
                if (arr[i]) {
                    pushHistory('review-status');
                    arr[i].status = val;
                    hasChanges = dirtyNow();
                    scheduleDraftSave();
                    updateUI();
                    if (val === 'published') {
                        publishReviewNow('Отзыв одобрен — публикую на сайте…');
                    } else {
                        window.ObrazToast && window.ObrazToast.show('Отзыв скрыт с сайта');
                    }
                }
                return;
            }
            if (t.closest('[data-req-link]')) { return; }
            if (t.closest('[data-dup-arr]')) {
                const b = t.closest('[data-dup-arr]');
                duplicateItem(b.dataset.dupArr, Number(b.dataset.dupIdx));
                return;
            }
            if (t.closest('[data-inbox-review-set]')) {
                const b = t.closest('[data-inbox-review-set]');
                moderateInboxReview(Number(b.dataset.inboxIdx), b.dataset.inboxReviewSet);
                return;
            }
            if (t.closest('[data-inbox-request-status]')) { /* select, обрабатывается в change */ }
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
            if (t.id === 'adminReqRole') { requestRole = t.value; applyRequestFilter(); return; }
            if (t.id === 'pubShowToken') {
                const inp = document.getElementById('pubToken');
                if (inp) inp.type = t.checked ? 'text' : 'password';
                return;
            }
            if (t.id === 'pubRememberToken') {
                const cfg = readPubConfig();
                cfg.rememberToken = !!t.checked;
                writeToken(cfg.token || '', cfg.rememberToken);
                return;
            }
            if (t.id === 'hideAdminTrigger') {
                try {
                    if (t.checked) localStorage.setItem(HIDE_TRIGGER_KEY, '1');
                    else localStorage.removeItem(HIDE_TRIGGER_KEY);
                } catch (e) {}
                applyTriggerVisibility();
                window.ObrazToast && window.ObrazToast.show(t.checked ? 'Кнопка входа скрыта. Открыть админку: Ctrl+Shift+A или ?admin=1' : 'Кнопка входа снова видна');
                return;
            }
            if (t.dataset.inboxReqStatus !== undefined) {
                const key = t.dataset.inboxReqStatus;
                updateInboxMeta(key, { status: t.value });
                updateUI();
                return;
            }
            if (t.dataset.inboxReqNote !== undefined) {
                updateInboxMeta(t.dataset.inboxReqNote, { note: t.value });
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
            } else if (t.dataset.inboxReqNote !== undefined) {
                updateInboxMeta(t.dataset.inboxReqNote, { note: t.value });
            }
        });

        // Ctrl+Shift+A — открыть вход в админку с любой страницы (работает даже если шестерёнка скрыта)
        document.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key || '').toLowerCase() === 'a') {
                e.preventDefault();
                if (adminModal.classList.contains('is-open')) return;
                loginModal.classList.remove('is-open');
                openAdminFromUI();
            }
        });

        // Ctrl/⌘+S — черновик, Ctrl/⌘+Z — отмена, Ctrl/⌘+Shift+Z — вернуть, ? — справка
        document.addEventListener('keydown', (e) => {
            const mod = e.metaKey || e.ctrlKey;
            const key = (e.key || '').toLowerCase();
            const target = e.target;
            const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
            if (tourActive) {
                if (key === 'escape') { e.preventDefault(); endTour(false); }
                else if (key === 'arrowright') { e.preventDefault(); tourNext(); }
                else if (key === 'arrowleft') { e.preventDefault(); tourPrevStep(); }
                return;
            }
            const helpOpen = helpModal && helpModal.classList.contains('is-open');

            if (helpOpen) {
                if (key === 'escape') { e.preventDefault(); closeHelp(); }
                return;
            }
            if (!adminModal.classList.contains('is-open')) return;

            if (mod && key === 's') {
                e.preventDefault();
                saveDraftNow();
            } else if (mod && key === 'z' && !typing) {
                e.preventDefault();
                if (e.shiftKey) doRedo(); else doUndo();
            } else if (mod && key === 'p' && e.shiftKey) {
                e.preventDefault();
                toggleLivePreview();
            } else if ((key === '?' || (e.shiftKey && e.key === '/')) && !typing) {
                e.preventDefault();
                openHelp();
            } else if (key === 'escape' && !document.querySelector('.modal.is-open:not(#adminModal)')) {
                const preview = previewPanelEl();
                if (preview && preview.classList.contains('is-overlay')) setPreviewOverlay(false);
            }
        });

        // Автоблокировка по бездействию (20 минут)
        let lastActivityAt = Date.now();
        const markActivity = () => { if (adminModal.classList.contains('is-open')) lastActivityAt = Date.now(); };
        ['pointerdown', 'keydown', 'input', 'scroll'].forEach(ev => document.addEventListener(ev, markActivity, { passive: true, capture: true }));
        setInterval(() => {
            if (!adminModal.classList.contains('is-open')) { lastActivityAt = Date.now(); return; }
            if (Date.now() - lastActivityAt > 20 * 60 * 1000) {
                if (livePreviewOn) closeLivePreview();
                clearSession();
                adminModal.classList.remove('is-open');
                document.body.style.overflow = '';
                lastActivityAt = Date.now();
                window.ObrazToast && window.ObrazToast.show('Админка заблокирована из-за бездействия — введите PIN снова');
            }
        }, 30000);

        // Предупреждение при закрытии вкладки с неопубликованными правками
        window.addEventListener('beforeunload', (e) => {
            if (adminModal.classList.contains('is-open') && dirtyNow()) {
                e.preventDefault();
                e.returnValue = '';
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

        openAdminDeepLink();
    };

    let lastActivityAtGlobal = Date.now();
    const openAdmin = () => {
        adminModal.classList.add('is-open');
        document.body.style.overflow = 'hidden';
        lastActivityAtGlobal = Date.now();
        const loaded = loadInitialAdminData();
        adminData = loaded.data;
        hasChanges = dirtyNow();
        undoStack.length = 0;
        redoStack.length = 0;
        updateHistoryButtons();
        updateStatus();
        autoSiteCheckDone = false;
        updateUI();
        if (loaded.restored) {
            window.ObrazToast && window.ObrazToast.show('Восстановлен неопубликованный черновик от ' + fmtDate(new Date(draftSavedAt).toISOString()));
        }
    };

    const PAGE_LABELS = { overview: 'Обзор', stats: 'Статистика', index: 'Главная', about: 'О себе', parents: 'Родителям', teens: 'Подросткам', journal: 'Журнал', reviews: 'Отзывы', documents: 'Документы', requests: 'Заявки с сайта', seo: 'SEO и соцсети', media: 'Медиафайлы', settings: 'Публикация и настройки' };
    const SECTION_LABELS = {
        hero: 'Hero', about: 'О себе', directions: 'Направления', services: 'Услуги', process: 'Процесс',
        quiz: 'Навигатор', result: 'Результат', events: 'События', reviews: 'Отзывы', faq: 'FAQ', marquee: 'Бегущая строка',
        contact: 'Контакты', site: 'Сайт и контакты'
    };

    let baseDocumentTitle = '';
    const syncDocumentTitle = () => {
        if (!adminModal.classList.contains('is-open')) {
            if (baseDocumentTitle && document.title !== baseDocumentTitle && document.title.indexOf(' — админка') !== -1) document.title = baseDocumentTitle;
            return;
        }
        if (!baseDocumentTitle) baseDocumentTitle = document.title.replace(/^● /, '').replace(/ — админка$/, '');
        const want = (hasChanges ? '● ' : '') + baseDocumentTitle + ' — админка';
        if (document.title !== want) document.title = want;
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
            if (statusText.title !== info) statusText.title = info;
        }
        syncDocumentTitle();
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

    const previewPanelEl = () => adminModal.querySelector('.admin-preview');
    const syncPreviewLabels = () => {
        const preview = previewPanelEl();
        const insideBtn = document.getElementById('adminPreviewToggle');
        const mobileBtn = document.getElementById('adminMobilePreviewBtn');
        const open = !!(preview && preview.classList.contains('is-overlay'));
        if (insideBtn) {
            insideBtn.textContent = open ? '← Редактор' : 'Превью';
            insideBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        }
        if (mobileBtn) {
            mobileBtn.textContent = open ? '← Редактор' : 'Превью';
            mobileBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        }
    };
    const setPreviewOverlay = (open) => {
        const preview = previewPanelEl();
        if (!preview) return;
        preview.classList.toggle('is-overlay', !!open);
        syncPreviewLabels();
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
        const ws = document.getElementById('adminWidthSwitch');
        if (ws) ws.hidden = false;
        const previewPanel = previewPanelEl();
        if (previewPanel && isMobileAdmin()) previewPanel.classList.add('is-overlay');
        syncPreviewLabels();
        applyLiveWidth(liveWidth);
    };

    const closeLivePreview = () => {
        livePreviewOn = false;
        liveFrame = null;
        const btn = document.getElementById('adminLivePreviewBtn');
        if (btn) { btn.classList.remove('is-active'); btn.textContent = 'Живой сайт'; btn.setAttribute('aria-pressed', 'false'); }
        const ws = document.getElementById('adminWidthSwitch');
        if (ws) ws.hidden = true;
        renderPreview();
    };

    const toggleLivePreview = () => {
        if (livePreviewOn) closeLivePreview();
        else openLivePreview();
    };

    let autoSiteCheckDone = false;
    const maybeAutoSiteCheck = () => {
        if (currentPage !== 'overview' || autoSiteCheckDone || siteCheckRunning || siteCheckResults) return;
        autoSiteCheckDone = true;
        setTimeout(() => {
            if (currentPage === 'overview' && !siteCheckRunning && !siteCheckResults && adminModal.classList.contains('is-open')) runSiteCheck();
        }, 400);
    };

    const updateUI = () => {
        updateStatus();
        renderEditor();
        schedulePreview();
        maybeAutoSiteCheck();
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
            const role = el.dataset.reqRole || '';
            const hay = (el.textContent || '').toLowerCase();
            const okStatus = requestFilter === 'all' || status === requestFilter;
            const okRole = requestRole === 'all' || !requestRole || role === requestRole;
            const okQ = !q || hay.includes(q);
            const show = okStatus && okRole && okQ;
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

    const renderVersionsList = () => {
        const list = readVersions();
        if (!list.length) return '<p class="admin-hint">Снимков пока нет — они появляются при сохранении черновика, публикации и автосохранении.</p>';
        return `<div class="admin-versions">${list.map((v, i) => `
            <div class="admin-version">
                <div>
                    <strong>${esc(fmtDate(new Date(v.ts).toISOString()))}</strong>
                    <span class="admin-hint">${esc(v.label || 'Снимок')}</span>
                </div>
                <button type="button" class="btn btn--ghost admin-tool-btn" data-version-restore="${i}">Восстановить</button>
            </div>`).join('')}</div>`;
    };

    const renderSiteCheckResults = () => {
        const r = siteCheckResults;
        if (!r) return '';
        const groups = [
            { title: 'Ошибки', cls: 'error', items: r.errors },
            { title: 'Предупреждения', cls: 'warn', items: r.warnings },
            { title: 'Всё хорошо', cls: 'ok', items: r.ok }
        ];
        let html = '';
        groups.forEach(g => {
            if (!g.items || !g.items.length) return;
            html += `<div class="admin-check-group admin-check-group--${g.cls}"><strong>${g.title} (${g.items.length})</strong><ul>${g.items.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`;
        });
        if (!html) html = '<p class="admin-ok">Проблем не найдено.</p>';
        return `<div class="admin-check">${html}</div>`;
    };

    const runSiteCheck = async () => {
        if (siteCheckRunning) return;
        siteCheckRunning = true;
        siteCheckResults = null;
        renderEditor();
        const errors = [];
        const warnings = [];
        const ok = [];
        const d = adminData || {};
        const site = d.site || {};

        // 1. Обязательные поля и формат контактов
        REQUIRED_PATHS.forEach((path) => {
            const v = getByPath(d, path);
            if (typeof v !== 'string' || !v.trim()) errors.push('Пустое обязательное поле: ' + path);
        });
        const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
        const isUrl = (v) => /^https?:\/\//i.test(v);
        if (site.email && !isEmail(site.email)) errors.push('Некорректный e-mail: ' + site.email);
        if (site.formEmail && !isEmail(site.formEmail)) errors.push('Некорректный e-mail для заявок: ' + site.formEmail);
        ['telegram', 'whatsapp', 'webhookUrl', 'inboxUrl'].forEach((k) => {
            if (site[k] && !isUrl(site[k])) errors.push('Некорректная ссылка site.' + k + ': ' + site[k]);
        });
        if (!errors.length) ok.push('Обязательные поля и форматы контактов в порядке.');

        // 2. Заглушки
        if (/@example\.(com|org|net)$/i.test(site.email || '')) warnings.push('E-mail hello@example.com — заглушка, замените на реальный.');
        if (/79000000000/.test(site.whatsapp || '')) warnings.push('WhatsApp содержит шаблонный номер 7 900 000-00-00.');
        if (!site.webhookUrl && !site.formEmail && /@example\./i.test(site.email || '')) warnings.push('Доставка заявок не настроена: укажите e-mail для заявок или webhook.');

        // 3. Alt-тексты
        if (!String(d.hero && d.hero.photoAlt || '').trim()) warnings.push('У фото в Hero не заполнен alt-текст.');
        else ok.push('Alt-текст главного фото заполнен.');

        // 4. Изображения: проверяем, что файлы загружаются
        const imgPaths = new Set();
        const walkImages = (node, keyPath) => {
            if (typeof node === 'string') {
                if (/\.(png|jpe?g|webp|gif|svg)(\?.*)?$/i.test(node) && !/^https?:/i.test(node)) imgPaths.add(node);
            } else if (Array.isArray(node)) {
                node.forEach((x, i) => walkImages(x, keyPath + '.' + i));
            } else if (node && typeof node === 'object') {
                Object.keys(node).forEach(k => walkImages(node[k], keyPath ? (keyPath + '.' + k) : k));
            }
        };
        walkImages(d, '');
        const checkImage = (u) => new Promise((resolve) => {
            const img = new Image();
            img.onload = () => resolve(true);
            img.onerror = () => resolve(false);
            img.src = u;
        });
        for (const u of Array.from(imgPaths)) {
            const exists = await checkImage(u);
            if (exists) ok.push('Изображение найдено: ' + u);
            else errors.push('Изображение не найдено: ' + u);
        }

        // 5. Документы
        if (d.documentsPage && Array.isArray(d.documentsPage.docs)) {
            for (const doc of d.documentsPage.docs) {
                if (!doc.file || doc.file === '#') { warnings.push('У документа «' + (doc.title || '') + '» не указана ссылка.'); continue; }
                try {
                    const res = await fetch(doc.file, { method: 'HEAD' });
                    if (res.ok) ok.push('Документ доступен: ' + doc.file);
                    else errors.push('Документ не найден (' + res.status + '): ' + doc.file);
                } catch (e) {
                    warnings.push('Не удалось проверить документ: ' + doc.file);
                }
            }
        }

        // 6. Ссылки на страницах сайта
        const pages = ['index.html', 'about.html', 'parents.html', 'teens.html', 'journal.html', 'reviews.html', 'documents.html'];
        for (const page of pages) {
            try {
                const res = await fetch(page);
                if (!res.ok) { errors.push('Страница недоступна (' + res.status + '): ' + page); continue; }
                const html = await res.text();
                const doc = new DOMParser().parseFromString(html, 'text/html');
                const links = Array.from(doc.querySelectorAll('a[href]')).map(a => a.getAttribute('href'));
                const broken = new Set();
                for (const href of links) {
                    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:') || /^https?:/i.test(href) || href.startsWith('javascript:')) continue;
                    const clean = href.split('#')[0].split('?')[0];
                    if (!clean) continue;
                    try {
                        const r2 = await fetch(clean, { method: 'HEAD' });
                        if (!r2.ok) broken.add(clean);
                    } catch (e) { broken.add(clean); }
                }
                if (broken.size) errors.push('Битые внутренние ссылки на ' + page + ': ' + Array.from(broken).join(', '));
                else ok.push('Внутренние ссылки на ' + page + ' в порядке.');
            } catch (e) {
                warnings.push('Не удалось прочитать страницу для проверки ссылок: ' + page);
            }
        }

        siteCheckRunning = false;
        siteCheckResults = { errors, warnings, ok, at: Date.now() };
        renderEditor();
        window.ObrazToast && window.ObrazToast.show(errors.length ? 'Проверка нашла ошибки: ' + errors.length : 'Проверка завершена');
    };

    const SEARCH_PAGE_GROUPS = {
        hero: 'index', about: 'index', audience: 'index', guarantees: 'index', directions: 'index', services: 'index',
        process: 'index', result: 'index', events: 'index', quiz: 'index', faq: 'index', marquee: 'index', contact: 'index', site: 'index',
        aboutPage: 'about', parentsPage: 'parents', teensPage: 'teens', journalPage: 'journal', reviewsPage: 'reviews', documentsPage: 'documents', seo: 'seo'
    };
    const SEARCH_PAGE_TITLES = { index: 'Главная', about: 'О себе', parents: 'Родителям', teens: 'Подросткам', journal: 'Журнал', reviews: 'Отзывы', documents: 'Документы', seo: 'SEO и соцсети', settings: 'Настройки', requests: 'Заявки', media: 'Медиа', overview: 'Обзор' };
    const SEARCH_SECTION_TITLES = {
        hero: 'Hero', about: 'О себе', audience: 'Кому помогаю', guarantees: 'Гарантии', directions: 'Направления', services: 'Услуги',
        process: 'Процесс', quiz: 'Навигатор', result: 'Результат', events: 'События', reviews: 'Отзывы', faq: 'FAQ', marquee: 'Бегущая строка',
        contact: 'Контакты', site: 'Сайт', aboutPage: 'О себе', parentsPage: 'Родителям', teensPage: 'Подросткам', journalPage: 'Журнал', reviewsPage: 'Отзывы', documentsPage: 'Документы', seo: 'SEO'
    };

    const renderGlobalSearch = (q) => {
        const box = document.getElementById('adminGlobalResults');
        if (!box) return;
        const query = (q || '').trim().toLowerCase();
        if (query.length < 2) { box.hidden = true; box.innerHTML = ''; return; }
        const results = [];
        const walk = (node, path) => {
            if (typeof node === 'string' || typeof node === 'number') {
                const str = String(node);
                if (str.toLowerCase().includes(query) && path) results.push({ path, val: str });
            } else if (Array.isArray(node)) {
                node.forEach((x, i) => walk(x, path ? (path + '.' + i) : String(i)));
            } else if (node && typeof node === 'object') {
                Object.keys(node).forEach((k) => {
                    if (k === '_meta' || k === '_note') return;
                    walk(node[k], path ? (path + '.' + k) : k);
                });
            }
        };
        walk(stripMeta(adminData || {}), '');
        const seenPages = new Set();
        const limited = results.slice(0, 20);
        if (!limited.length) {
            box.hidden = false;
            box.innerHTML = '<div class="admin-search-global__empty">Ничего не найдено по всем страницам.</div>';
            return;
        }
        box.hidden = false;
        box.innerHTML = `<div class="admin-search-global__title">Найдено на страницах (${results.length}):</div>` +
            limited.map((r) => {
                const top = r.path.split('.')[0];
                const page = SEARCH_PAGE_GROUPS[top] || top;
                const section = page === 'index' ? top : (page === 'about' ? 'about' : (page === 'journal' ? 'journal' : (page === 'reviews' ? 'reviews' : (page === 'documents' ? 'documents' : (page === 'seo' ? 'seo' : page)))));
                const idx = r.val.toLowerCase().indexOf(query);
                const start = Math.max(0, idx - 30);
                const snippet = (start > 0 ? '…' : '') + r.val.slice(start, start + 90) + (r.val.length > start + 90 ? '…' : '');
                return `<button type="button" class="admin-gs-item" data-gs-page="${esc(page)}" data-gs-section="${esc(section)}" data-gs-path="${esc(r.path)}">
                    <span class="admin-gs-item__where">${esc(SEARCH_PAGE_TITLES[page] || page)} → ${esc(SEARCH_SECTION_TITLES[section] || section)}</span>
                    <span class="admin-gs-item__text">${esc(snippet)}</span>
                </button>`;
            }).join('');
    };

    const jumpToSearchResult = (page, section, path) => {
        if (!PAGE_FILES[page] && page !== 'seo' && page !== 'media' && page !== 'settings' && page !== 'overview' && page !== 'requests') return;
        pageSelect.value = page;
        currentPage = page;
        currentSection = section || (page === 'index' ? 'hero' : page);
        const box = document.getElementById('adminGlobalResults');
        if (box) { box.hidden = true; box.innerHTML = ''; }
        if (searchInput) searchInput.value = '';
        if (livePreviewOn) {
            const url = livePreviewUrl();
            if (url && liveFrame) liveFrame.src = url;
            else closeLivePreview();
        }
        updateUI();
        if (!path) return;
        setTimeout(() => {
            const el = formContainer.querySelector('[data-bind="' + (window.CSS && CSS.escape ? CSS.escape(path) : path) + '"]');
            if (el) {
                el.scrollIntoView({ block: 'center', behavior: 'smooth' });
                el.classList.add('is-search-hit');
                setTimeout(() => el.classList.remove('is-search-hit'), 1800);
                try { el.focus({ preventScroll: true }); } catch (e) {}
            }
        }, 80);
    };

    const buildSeoHtml = () => {
        const seoPages = (adminData.seo && adminData.seo.pages) || {};
        const pages = ['index', 'about', 'parents', 'teens', 'journal', 'reviews', 'documents'];
        if (!pages.includes(seoPage)) seoPage = 'index';
        const cur = (seoPages[seoPage] || {});
        const pageTitles = { index: 'Главная', about: 'О себе', parents: 'Родителям', teens: 'Подросткам', journal: 'Журнал', reviews: 'Отзывы', documents: 'Документы' };
        const baseUrl = SITE_URL.replace(/\/$/, '') + '/' + (seoPage === 'index' ? '' : seoPage + '.html');
        const lenClass = (n, min, max) => n >= min && n <= max ? 'ok' : (n > max ? 'over' : 'short');
        const titleVal = cur.title || '';
        const descVal = cur.description || '';
        const ogImage = cur.ogImage || '';
        const imgUrl = ogImage ? new URL(ogImage, location.href).href : '';
        return `
            <div class="admin-seo">
                <h2 class="admin-overview__title">SEO и соцсети</h2>
                <p class="admin-hint">Заголовок и описание страницы для поисковиков и соцсетей. После правки нажмите «Опубликовать на сайте».</p>
                <div class="admin-tabs">
                    ${pages.map(p => `<button type="button" class="admin-tab ${p === seoPage ? 'is-active' : ''}" data-seo-page="${p}">${pageTitles[p]}</button>`).join('')}
                </div>
                <label class="form__label">Title (заголовок в поиске)
                    <input type="text" class="form__input" data-bind="seo.pages.${seoPage}.title" value="${esc(titleVal)}" data-seo-counted="title">
                    <span class="admin-counter" id="seoTitleCount"></span>
                </label>
                <label class="form__label">Description (описание в поиске)
                    <textarea class="form__input" rows="3" data-bind="seo.pages.${seoPage}.description" data-seo-counted="description">${esc(descVal)}</textarea>
                    <span class="admin-counter" id="seoDescCount"></span>
                </label>
                <label class="form__label">OG Title (для соцсетей)<input type="text" class="form__input" data-bind="seo.pages.${seoPage}.ogTitle" value="${esc(cur.ogTitle || '')}"></label>
                <label class="form__label">OG Description<textarea class="form__input" rows="2" data-bind="seo.pages.${seoPage}.ogDescription">${esc(cur.ogDescription || '')}</textarea></label>
                <label class="form__label">Картинка для соцсетей (og:image)
                    <input type="text" class="form__input" data-bind="seo.pages.${seoPage}.ogImage" value="${esc(ogImage)}">
                    <button type="button" class="admin-link-btn" data-open-media="seo.pages.${seoPage}.ogImage">Выбрать из медиатеки</button>
                </label>
                <div class="admin-seo-previews">
                    <div class="admin-seo-preview">
                        <div class="admin-seo-preview__label">Как это выглядит в Google</div>
                        <div class="admin-google-snippet">
                            <div class="admin-google-snippet__url">${esc(baseUrl.replace(/^https?:\/\//, ''))}</div>
                            <div class="admin-google-snippet__title" id="seoGoogleTitle">${esc(titleVal || 'Заголовок страницы')}</div>
                            <div class="admin-google-snippet__desc" id="seoGoogleDesc">${esc(descVal || 'Описание страницы')}</div>
                        </div>
                    </div>
                    <div class="admin-seo-preview">
                        <div class="admin-seo-preview__label">Как это выглядит в соцсетях</div>
                        <div class="admin-social-card">
                            <div class="admin-social-card__img" id="seoSocialImg" style="${imgUrl ? `background-image:url('${esc(imgUrl)}')` : ''}">${imgUrl ? '' : 'Нет картинки'}</div>
                            <div class="admin-social-card__body">
                                <div class="admin-social-card__domain">${esc(SITE_URL.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</div>
                                <div class="admin-social-card__title" id="seoSocialTitle">${esc(cur.ogTitle || titleVal || 'Заголовок')}</div>
                                <div class="admin-social-card__desc" id="seoSocialDesc">${esc(cur.ogDescription || descVal || 'Описание')}</div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>`;
    };

    const updateSeoCounters = () => {
        const titleInput = formContainer.querySelector('[data-seo-counted="title"]');
        const descInput = formContainer.querySelector('[data-seo-counted="description"]');
        if (!titleInput && !descInput) return;
        const t = titleInput ? titleInput.value.trim() : '';
        const dsc = descInput ? descInput.value.trim() : '';
        const tEl = document.getElementById('seoTitleCount');
        const dEl = document.getElementById('seoDescCount');
        const cls = (n, min, max) => n >= min && n <= max ? 'ok' : (n > max ? 'over' : 'short');
        const note = (n, min, max) => n < min ? ` (рекомендуется ${min}–${max})` : (n > max ? ` (слишком длинно, лучше до ${max})` : ' (хорошо)');
        if (tEl) { tEl.textContent = t.length + ' симв.' + note(t.length, 30, 60); tEl.className = 'admin-counter is-' + cls(t.length, 30, 60); }
        if (dEl) { dEl.textContent = dsc.length + ' симв.' + note(dsc.length, 70, 160); dEl.className = 'admin-counter is-' + cls(dsc.length, 70, 160); }
        const gt = document.getElementById('seoGoogleTitle'); if (gt) gt.textContent = t || 'Заголовок страницы';
        const gd = document.getElementById('seoGoogleDesc'); if (gd) gd.textContent = dsc || 'Описание страницы';
        const st = document.getElementById('seoSocialTitle'); if (st) st.textContent = getByPath(adminData, 'seo.pages.' + seoPage + '.ogTitle') || t || 'Заголовок';
        const sd = document.getElementById('seoSocialDesc'); if (sd) sd.textContent = getByPath(adminData, 'seo.pages.' + seoPage + '.ogDescription') || dsc || 'Описание';
        const si = document.getElementById('seoSocialImg');
        const img = getByPath(adminData, 'seo.pages.' + seoPage + '.ogImage') || '';
        if (si) {
            try { const abs = img ? new URL(img, location.href).href : ''; si.style.backgroundImage = abs ? `url('${abs}')` : ''; si.textContent = abs ? '' : 'Нет картинки'; } catch (e) {}
        }
    };

    const mediaRawUrl = (path) => {
        const cfg = readPubConfig();
        return 'https://raw.githubusercontent.com/' + cfg.owner + '/' + cfg.repo + '/' + cfg.branch + '/' + path;
    };

    const fallbackMediaList = () => {
        const set = new Set(['assets/images/logo.png', 'assets/images/hero-consultant.jpg']);
        const walk = (node) => {
            if (typeof node === 'string') {
                if (/\.(png|jpe?g|webp|gif|svg)(\?.*)?$/i.test(node) && !/^https?:/i.test(node)) set.add(node);
            } else if (Array.isArray(node)) node.forEach(walk);
            else if (node && typeof node === 'object') Object.values(node).forEach(walk);
        };
        walk(stripMeta(adminData || {}));
        return Array.from(set).map((path) => ({ name: path.split('/').pop(), path, raw: mediaRawUrl(path) }));
    };

    let mediaLoadedFromGitHub = false;
    const loadMediaFiles = async (force) => {
        if (mediaFiles.length && !force) return mediaFiles;
        const cfg = readPubConfig();
        const token = String(cfg.token || '').trim();
        const fallback = fallbackMediaList();
        if (!token) {
            mediaFiles = fallback;
            mediaLoadedFromGitHub = false;
            return mediaFiles;
        }
        try {
            const res = await fetch('https://api.github.com/repos/' + encodeURIComponent(cfg.owner) + '/' + encodeURIComponent(cfg.repo) + '/contents/assets/images?ref=' + encodeURIComponent(cfg.branch), { headers: githubHeaders(token) });
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const list = await res.json();
            const files = Array.isArray(list) ? list.filter(f => f.type === 'file' && /\.(png|jpe?g|webp|gif|svg)$/i.test(f.name)).map(f => ({
                name: f.name, path: f.path, size: f.size, sha: f.sha, raw: mediaRawUrl(f.path)
            })) : [];
            mediaFiles = files.length ? files : fallback;
            mediaLoadedFromGitHub = files.length > 0;
        } catch (e) {
            mediaFiles = fallback;
            mediaLoadedFromGitHub = false;
        }
        return mediaFiles;
    };

    const renderMediaGallery = (args) => {
        const opts = args || {};
        const pickMode = !!opts.pickTarget;
        const targetPath = opts.pickTarget || '';
        const list = mediaFiles.length ? mediaFiles : fallbackMediaList();
        const canUpload = !!String(readPubConfig().token || '').trim();
        return `
            <div class="admin-media">
                <div class="admin-media__toolbar">
                    <label class="btn btn--primary admin-tool-btn" style="cursor:pointer; margin:0;">
                        ${canUpload ? 'Загрузить изображение' : 'Сжать и скачать изображение'}
                        <input type="file" id="mediaUploadInput" accept="image/*" style="display:none;">
                    </label>
                    <button type="button" class="btn btn--ghost admin-tool-btn" data-media-action="refresh">Обновить список</button>
                    <span class="admin-hint" id="mediaUploadStatus">${mediaUploading ? 'Загружаю…' : ''}</span>
                </div>
                <p class="admin-hint">${canUpload ? 'Файл автоматически сжимается до 1600px и сохраняется в репозиторий (assets/images/) через GitHub API.' : 'GitHub-токен не настроен: можно сжать изображение и скачать файл, а затем загрузить его в репозиторий вручную. Для полного списка и загрузки из админки укажите токен в настройках.'}</p>
                ${!canUpload && !mediaLoadedFromGitHub ? '<p class="admin-hint">Показаны только изображения, уже используемые на сайте.</p>' : ''}
                <div class="admin-media__grid">
                    ${list.map((f) => `
                        <div class="admin-media__item">
                            <div class="admin-media__thumb"><img src="${esc(f.raw)}" alt="${esc(f.name)}" loading="lazy" onerror="this.style.opacity=.25"></div>
                            <div class="admin-media__name" title="${esc(f.path)}">${esc(f.name)}</div>
                            <div class="admin-media__actions">
                                ${pickMode ? `<button type="button" class="btn btn--primary admin-tool-btn" data-media-pick="${esc(f.path)}">Выбрать</button>` : `<button type="button" class="btn btn--ghost admin-tool-btn" data-media-copy="${esc(f.path)}">Копировать путь</button>`}
                            </div>
                        </div>`).join('')}
                </div>
                ${pickMode ? `<p class="admin-hint">Вы выбираете изображение для поля <code>${esc(targetPath)}</code>.</p>` : ''}
            </div>`;
    };

    const slugifyFilename = (name, ext) => {
        const base = String(name || 'image').replace(/\.[^.]+$/, '').toLowerCase()
            .replace(/[^a-z0-9а-яё]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'image';
        return base + '.' + ext;
    };

    const compressImageFile = (file, maxSize, quality) => new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            try {
                const limit = maxSize || 1600;
                let w = img.naturalWidth, h = img.naturalHeight;
                if (w > limit || h > limit) {
                    const k = Math.min(limit / w, limit / h);
                    w = Math.round(w * k); h = Math.round(h * k);
                }
                const canvas = document.createElement('canvas');
                canvas.width = w; canvas.height = h;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, w, h);
                URL.revokeObjectURL(url);
                const tryType = (type) => {
                    canvas.toBlob((blob) => {
                        if (!blob) { reject(new Error('Не удалось сжать изображение')); return; }
                        resolve({ blob, width: w, height: h, type });
                    }, type, quality || 0.82);
                };
                if (canvas.toDataURL('image/webp').startsWith('data:image/webp')) tryType('image/webp');
                else tryType('image/jpeg');
            } catch (e) { reject(e); }
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Не удалось прочитать изображение')); };
        img.src = url;
    });

    const blobToBase64 = (blob) => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const str = String(reader.result || '');
            resolve(str.slice(str.indexOf(',') + 1));
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });

    const downloadBlob = (blob, filename) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = filename; a.click();
        URL.revokeObjectURL(url);
    };

    const handleMediaUpload = async (file) => {
        if (!file || mediaUploading) return;
        mediaUploading = true;
        const statusEl = document.getElementById('mediaUploadStatus');
        if (statusEl) statusEl.textContent = 'Сжимаю изображение…';
        try {
            const out = await compressImageFile(file, 1600, 0.82);
            const ext = out.type === 'image/webp' ? 'webp' : 'jpg';
            let filename = slugifyFilename(file.name, ext);
            const cfg = readPubConfig();
            const token = String(cfg.token || '').trim();
            if (!token) {
                downloadBlob(out.blob, filename);
                mediaUploading = false;
                if (statusEl) statusEl.textContent = '';
                window.ObrazToast && window.ObrazToast.show('Сжатый файл скачан: ' + filename + ' (' + out.width + '×' + out.height + '). Загрузите его в assets/images/ вручную.');
                return;
            }
            if (statusEl) statusEl.textContent = 'Загружаю в GitHub…';
            const b64 = await blobToBase64(out.blob);
            const path = 'assets/images/' + filename;
            const url = 'https://api.github.com/repos/' + encodeURIComponent(cfg.owner) + '/' + encodeURIComponent(cfg.repo) + '/contents/' + path.split('/').map(encodeURIComponent).join('/');
            const headers = githubHeaders(token);
            const payload = {
                message: 'Изображение из админки: ' + filename,
                content: b64,
                branch: cfg.branch
            };
            let res = await fetch(url, { method: 'PUT', headers: Object.assign({ 'Content-Type': 'application/json' }, headers), body: JSON.stringify(payload) });
            if (res.status === 422) {
                // файл уже есть — добавляем суффикс
                const rand = Math.random().toString(36).slice(2, 6);
                filename = filename.replace(/(\.[a-z0-9]+)$/i, '-' + rand + '$1');
                const path2 = 'assets/images/' + filename;
                const url2 = 'https://api.github.com/repos/' + encodeURIComponent(cfg.owner) + '/' + encodeURIComponent(cfg.repo) + '/contents/' + path2.split('/').map(encodeURIComponent).join('/');
                payload.message = 'Изображение из админки: ' + filename;
                res = await fetch(url2, { method: 'PUT', headers: Object.assign({ 'Content-Type': 'application/json' }, headers), body: JSON.stringify(payload) });
            }
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(errorMessageFor(res.status, err));
            }
            const finalPath = 'assets/images/' + filename;
            const newItem = { name: filename, path: finalPath, raw: mediaRawUrl(finalPath) + '?t=' + Date.now(), uploaded: true };
            mediaFiles = [newItem].concat(mediaFiles.filter(f => f.path !== finalPath));
            mediaUploading = false;
            if (statusEl) statusEl.textContent = '';
            window.ObrazToast && window.ObrazToast.show('Изображение загружено: ' + filename + ' (' + out.width + '×' + out.height + ')');
            if (mediaPickTarget) {
                usePickedMedia(finalPath);
            } else if (currentPage === 'media') {
                renderEditor();
            }
        } catch (err) {
            mediaUploading = false;
            const statusEl2 = document.getElementById('mediaUploadStatus');
            if (statusEl2) statusEl2.textContent = '';
            window.ObrazToast && window.ObrazToast.show('Ошибка загрузки: ' + (err.message || err));
        }
    };

    const usePickedMedia = (path) => {
        const target = mediaPickTarget;
        if (!target) return;
        updateData(target, path);
        const inp = formContainer.querySelector('[data-bind="' + (window.CSS && CSS.escape ? CSS.escape(target) : target) + '"]');
        if (inp) inp.value = path;
        closeMediaPicker();
        window.ObrazToast && window.ObrazToast.show('Изображение выбрано: ' + path);
    };

    const openMediaPicker = async (target) => {
        mediaPickTarget = target || '';
        const modal = document.getElementById('adminMediaModal');
        const body = document.getElementById('adminMediaPickerBody');
        if (!modal || !body) return;
        modal.classList.add('is-open');
        modal.setAttribute('aria-hidden', 'false');
        body.innerHTML = '<p class="admin-hint">Загружаю список файлов…</p>';
        await loadMediaFiles(false);
        body.innerHTML = renderMediaGallery({ pickTarget: mediaPickTarget });
        bindMediaControls(body, true);
    };

    const closeMediaPicker = () => {
        mediaPickTarget = '';
        const modal = document.getElementById('adminMediaModal');
        if (modal) { modal.classList.remove('is-open'); modal.setAttribute('aria-hidden', 'true'); }
    };

    const bindMediaControls = (root, pickMode) => {
        const uploadInput = root.querySelector('#mediaUploadInput');
        if (uploadInput) uploadInput.addEventListener('change', (e) => {
            const f = e.target.files && e.target.files[0];
            if (f) handleMediaUpload(f);
            e.target.value = '';
        });
        root.querySelectorAll('[data-media-action="refresh"]').forEach(b => b.addEventListener('click', async () => {
            mediaFiles = [];
            await loadMediaFiles(true);
            if (pickMode || mediaPickTarget) {
                const body = document.getElementById('adminMediaPickerBody');
                if (body) { body.innerHTML = renderMediaGallery({ pickTarget: mediaPickTarget }); bindMediaControls(body, true); }
            } else {
                renderEditor();
            }
            window.ObrazToast && window.ObrazToast.show(mediaLoadedFromGitHub ? 'Список файлов обновлён' : 'Показаны только используемые на сайте изображения (нужен токен для полного списка)');
        }));
        root.querySelectorAll('[data-media-pick]').forEach(b => b.addEventListener('click', () => usePickedMedia(b.dataset.mediaPick)));
        root.querySelectorAll('[data-media-copy]').forEach(b => b.addEventListener('click', () => {
            const path = b.dataset.mediaCopy;
            const done = () => window.ObrazToast && window.ObrazToast.show('Путь скопирован: ' + path);
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(path).then(done, () => prompt('Путь к файлу:', path));
            else prompt('Путь к файлу:', path);
        }));
    };

    const buildMediaHtml = () => {
        return `
            <div class="admin-media-page">
                <h2 class="admin-overview__title">Медиафайлы</h2>
                <p class="admin-hint">Здесь можно сжать и загрузить новое изображение в <code>assets/images/</code>, а затем выбрать его для фото Hero или картинки соцсетей в SEO. Нужен GitHub-токен в настройках.</p>
                ${renderMediaGallery({})}
            </div>`;
    };

    const applyLiveWidth = (width) => {
        liveWidth = width || 'desktop';
        if (liveFrame) {
            liveFrame.classList.toggle('is-tablet', liveWidth === 'tablet');
            liveFrame.classList.toggle('is-phone', liveWidth === 'phone');
        }
        document.querySelectorAll('[data-live-width]').forEach(b => b.classList.toggle('is-active', b.dataset.liveWidth === liveWidth));
    };

    const APPS_SCRIPT_SNIPPET = [
        '/** Шаблон Google Apps Script: заявки → таблица + Telegram, чтение для админки.',
        ' * 1) Создайте таблицу, вставьте скрипт (Расширения → Apps Script).',
        ' * 2) Укажите BOT_TOKEN и CHAT_ID (или оставьте пустыми, если Telegram не нужен).',
        ' * 3) Разверните: Deploy → New deployment → Web app → Execute as: Me → Who has access: Anyone.',
        ' * 4) URL вида https://script.google.com/macros/s/…/exec вставьте в админке в «Webhook URL» и «URL чтения заявок». */',
        'const BOT_TOKEN = "ВСТАВЬТЕ_ТОКЕН_БОТА";',
        'const CHAT_ID = "ВСТАВЬТЕ_CHAT_ID";',
        'const SHEET_NAME = "Заявки";',
        '',
        'function doPost(e) {',
        '  try {',
        '    const data = JSON.parse(e.postData.contents || "{}");',
        '    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME) || SpreadsheetApp.getActiveSpreadsheet().insertSheet(SHEET_NAME);',
        '    if (sh.getLastRow() === 0) sh.appendRow(["Дата","Тип","Имя","Контакт","Роль","Сообщение","Оценка","Текст"]);',
        '    sh.appendRow([new Date(), data._type || "request", data.name || "", data.contact || "", data.role || "", data.message || data.text || "", data.rating || "", data.text || ""]);',
        '    if (BOT_TOKEN && CHAT_ID && BOT_TOKEN.indexOf("ВСТАВЬТЕ") === -1) {',
        '      const text = (data._type === "review" ? "Новый отзыв (на модерацию)" : "Новая заявка с сайта") + "\\n" + (data.name || "") + "\\n" + (data.contact || "") + "\\n" + (data.message || data.text || "");',
        '      UrlFetchApp.fetch("https://api.telegram.org/bot" + BOT_TOKEN + "/sendMessage", { method: "post", payload: { chat_id: CHAT_ID, text: text } });',
        '    }',
        '    return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);',
        '  } catch (err) {',
        '    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) })).setMimeType(ContentService.MimeType.JSON);',
        '  }',
        '}',
        '',
        'function doGet(e) {',
        '  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);',
        '  const items = [];',
        '  if (sh && sh.getLastRow() > 1) {',
        '    const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues();',
        '    rows.forEach(function (r, i) {',
        '      const type = String(r[1] || "request");',
        '      const item = { id: "row-" + (i + 2), _type: type, ts: r[0] ? new Date(r[0]).toISOString() : "", name: r[2], role: r[4] };',
        '      if (type === "review") { item.text = r[7] || r[5]; item.rating = Number(r[6]) || 5; }',
        '      else { item.contact = r[3]; item.message = r[5]; }',
        '      items.push(item);',
        '    });',
        '  }',
        '  return ContentService.createTextOutput(JSON.stringify(items.slice(-200).reverse())).setMimeType(ContentService.MimeType.JSON);',
        '}'
    ].join('\n');

    const copyAppsScriptSnippet = () => {
        const done = () => window.ObrazToast && window.ObrazToast.show('Шаблон скрипта скопирован в буфер обмена');
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(APPS_SCRIPT_SNIPPET).then(done, () => window.open('data:text/plain;charset=utf-8,' + encodeURIComponent(APPS_SCRIPT_SNIPPET), '_blank'));
        else window.prompt('Скопируйте шаблон:', APPS_SCRIPT_SNIPPET);
    };

    const INBOX_META_KEY = 'obraz_inbox_meta_v1';
    const INBOX_DONE_KEY = 'obraz_inbox_done_v1';
    const readInboxMeta = () => { try { return JSON.parse(localStorage.getItem(INBOX_META_KEY) || '{}') || {}; } catch (e) { return {}; } };
    const updateInboxMeta = (key, patch) => {
        const meta = readInboxMeta();
        meta[key] = Object.assign({}, meta[key] || {}, patch);
        try { localStorage.setItem(INBOX_META_KEY, JSON.stringify(meta)); } catch (e) {}
    };
    const readInboxDone = () => { try { const v = JSON.parse(localStorage.getItem(INBOX_DONE_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
    const markInboxDone = (key) => { const list = readInboxDone(); if (!list.includes(key)) list.push(key); try { localStorage.setItem(INBOX_DONE_KEY, JSON.stringify(list.slice(-500))); } catch (e) {} };

    const inboxKey = (item) => String(item.id || (item.ts || '') + '|' + (item.name || '') + '|' + (item.text || item.message || ''));

    const fetchInbox = async () => {
        const site = adminData.site || {};
        const url = String(site.inboxUrl || site.webhookUrl || '').trim();
        if (!url) {
            window.ObrazToast && window.ObrazToast.show('Укажите «URL чтения заявок и отзывов» в настройках или на вкладке «Сайт»');
            return;
        }
        window.ObrazToast && window.ObrazToast.show('Загружаю данные с сервера…');
        try {
            const res = await fetch(url, { method: 'GET', cache: 'no-store' });
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const json = await res.json();
            const raw = Array.isArray(json) ? json : (Array.isArray(json.items) ? json.items : []);
            inboxItems = raw.map((it) => {
                const copy = Object.assign({}, it);
                copy._kind = copy._kind || copy._type || ((copy.text && !copy.contact) ? 'review' : 'request');
                copy._key = inboxKey(copy);
                return copy;
            });
            inboxFetchedAt = Date.now();
            updateUI();
            window.ObrazToast && window.ObrazToast.show('Получено записей с сервера: ' + inboxItems.length);
        } catch (err) {
            window.ObrazToast && window.ObrazToast.show('Не удалось загрузить с сервера: ' + (err.message || err) + ' (проверьте доступ и CORS веб-приложения)');
        }
    };

    const publishReviewNow = async (pendingMsg) => {
        const cfg = readPubConfig();
        if (!String(cfg.token || '').trim()) {
            window.ObrazToast && window.ObrazToast.show('Отзыв одобрен. Чтобы он сразу появился на сайте, укажите GitHub-токен в «Публикация и настройки» и нажмите «Опубликовать на сайте».');
            return;
        }
        if (pendingMsg) window.ObrazToast && window.ObrazToast.show(pendingMsg);
        const ok = await publishNow({ auto: true });
        if (ok) window.ObrazToast && window.ObrazToast.show('Отзыв опубликован на сайте!');
    };

    const moderateInboxReview = (idx, action) => {
        const item = inboxItems[idx];
        if (!item) return;
        if (action === 'reject') {
            markInboxDone(item._key);
            updateUI();
            window.ObrazToast && window.ObrazToast.show('Отзыв отклонён');
            return;
        }
        if (action === 'publish') {
            pushHistory('inbox-review');
            if (!Array.isArray(adminData.reviewsPage.items)) adminData.reviewsPage.items = [];
            adminData.reviewsPage.items.push({
                name: item.name || 'Клиент',
                role: item.role || '',
                rating: Number(item.rating) || 5,
                text: item.text || item.message || '',
                status: 'published'
            });
            markInboxDone(item._key);
            hasChanges = dirtyNow();
            scheduleDraftSave();
            updateUI();
            publishReviewNow('Отзыв добавлен — публикую на сайте…');
        }
    };

    const restoreVersion = (idx) => {
        const list = readVersions();
        const v = list[idx];
        if (!v) return;
        if (!confirm('Восстановить версию от ' + fmtDate(new Date(v.ts).toISOString()) + ' в черновик? Текущие правки останутся в истории.')) return;
        pushHistory('restore-version');
        try {
            adminData = stripMeta(mergeDefaults(defaultsSnapshot(), JSON.parse(v.snap)));
            hasChanges = dirtyNow();
            scheduleDraftSave();
            updateUI();
            window.ObrazToast && window.ObrazToast.show('Версия восстановлена в черновик — проверьте и опубликуйте');
        } catch (e) {
            window.ObrazToast && window.ObrazToast.show('Не удалось восстановить версию');
        }
    };

    const duplicateItem = (arrPath, idx) => {
        const arr = getByPath(adminData, arrPath);
        if (!Array.isArray(arr) || !arr[idx]) return;
        pushHistory('duplicate:' + arrPath);
        const copy = JSON.parse(JSON.stringify(arr[idx]));
        arr.splice(idx + 1, 0, copy);
        hasChanges = dirtyNow();
        scheduleDraftSave();
        updateUI();
        window.ObrazToast && window.ObrazToast.show('Карточка продублирована');
    };

    const injectDuplicateButtons = () => {
        formContainer.querySelectorAll('.admin-card-item[data-arr][data-idx]').forEach(card => {
            const actions = card.querySelector('.admin-card-item__actions');
            if (!actions || actions.querySelector('[data-dup-arr]')) return;
            const b = document.createElement('button');
            b.type = 'button';
            b.title = 'Дублировать карточку';
            b.setAttribute('data-dup-arr', card.dataset.arr);
            b.setAttribute('data-dup-idx', card.dataset.idx);
            b.textContent = '⧉';
            actions.insertBefore(b, actions.querySelector('[data-del], .admin-btn-del'));
        });
    };

    const updateRequestBadge = () => {
        const opt = pageSelect ? pageSelect.querySelector('option[value="requests"]') : null;
        if (!opt) return;
        const localNew = loadRequests().filter(r => !r.status || r.status === 'new').length;
        const meta = readInboxMeta();
        const done = readInboxDone();
        const serverNew = inboxItems.filter(it => it._kind === 'request' && !done.includes(it._key) && ((meta[it._key] && meta[it._key].status) || 'new') === 'new').length;
        const total = localNew + serverNew;
        opt.textContent = 'Заявки с сайта' + (total ? ' (' + total + ')' : '');
    };

    const renderContactActions = (name, contact) => {
        const c = String(contact || '').trim();
        if (!c) return '';
        const text = encodeURIComponent('Здравствуйте, ' + (name || '') + '! Спасибо за заявку на сайте «Абсолем ПроРост». Подскажите, когда вам удобно обсудить запрос?');
        const out = [];
        if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) {
            out.push(`<a class="btn btn--ghost admin-tool-btn" href="mailto:${esc(c)}?subject=${encodeURIComponent('Заявка с сайта «Абсолем ПроРост»')}&body=${text}">Написать на e-mail</a>`);
        } else {
            const tg = c.match(/(?:t\.me\/|@)([A-Za-z0-9_]{3,})/);
            if (tg) out.push(`<a class="btn btn--ghost admin-tool-btn" href="https://t.me/${esc(tg[1])}" target="_blank" rel="noopener">Написать в Telegram</a>`);
            const digits = c.replace(/[^\d]/g, '');
            if (digits.length >= 10) out.push(`<a class="btn btn--ghost admin-tool-btn" href="https://wa.me/${digits}?text=${text}" target="_blank" rel="noopener">Написать в WhatsApp</a>`);
        }
        return out.length ? `<div class="admin-req-actions">${out.join('')}</div>` : '';
    };


    // =========================================================
    // СТАТИСТИКА: контент сайта + GoatCounter API (посетители, страницы,
    // источники, браузеры, ОС, экраны, страны, языки, события).
    // API-токен хранится только в этом браузере (localStorage) и не публикуется.
    // =========================================================
    const STATS_TOKEN_KEY = 'obraz_goatcounter_token';

    const getStatsToken = () => { try { return String(localStorage.getItem(STATS_TOKEN_KEY) || '').trim(); } catch (e) { return ''; } };
    const getStatsCode = () => {
        const raw = (adminData && adminData.site && adminData.site.goatcounter) || '';
        const norm = window.ObrazAnalytics && window.ObrazAnalytics.normalize ? window.ObrazAnalytics.normalize(raw) : String(raw).trim().toLowerCase();
        return norm || '';
    };
    const saveStatsToken = () => {
        const inp = document.getElementById('statsTokenInput');
        const val = inp ? String(inp.value || '').trim() : '';
        try { localStorage.setItem(STATS_TOKEN_KEY, val); } catch (e) {}
        window.ObrazToast && window.ObrazToast.show(val ? 'Токен API сохранён в этом браузере' : 'Токен API удалён');
    };

    const statsPeriod = (range) => {
        const end = new Date();
        end.setMinutes(0, 0, 0);
        let start = null;
        if (range === 'today') { start = new Date(); start.setHours(0, 0, 0, 0); }
        else if (range === '7d') { start = new Date(end.getTime() - 6 * 864e5); start.setHours(0, 0, 0, 0); }
        else if (range === '30d') { start = new Date(end.getTime() - 29 * 864e5); start.setHours(0, 0, 0, 0); }
        return { start: start ? start.toISOString() : '', end: end.toISOString() };
    };

    const statsApi = async (code, token, path, params) => {
        const qs = new URLSearchParams(params || {}).toString();
        const r = await fetch(`https://${code}.goatcounter.com/api/v0/${path}${qs ? '?' + qs : ''}`, {
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token }
        });
        if (!r.ok) {
            let extra = '';
            try { const j = await r.json(); extra = j && (j.error || (j.errors ? JSON.stringify(j.errors) : '')) || ''; } catch (e) {}
            throw new Error('HTTP ' + r.status + (extra ? ': ' + extra : ''));
        }
        return r.json();
    };
    const statsPause = (ms) => new Promise(r => setTimeout(r, ms));

    const loadStats = async () => {
        if (statsLoading) return;
        statsError = '';
        const code = getStatsCode();
        const token = getStatsToken();
        if (!code) {
            statsError = 'Код счётчика GoatCounter не задан. Укажите его в «Публикация и настройки» → блок «Сайт и контакты» (или на главной → «Сайт»), затем сохраните черновик, опубликуйте и вернитесь сюда.';
            statsData = null;
            renderEditor();
            return;
        }
        if (!token) {
            statsError = 'Не указан API-токен GoatCounter — без него админка не может запросить статистику. Создайте токен в GoatCounter (меню пользователя → API), вставьте его ниже и нажмите «Сохранить токен». Токен хранится только в этом браузере.';
            statsData = null;
            renderEditor();
            return;
        }
        statsLoading = true;
        statsError = '';
        renderEditor();
        try {
            const period = statsPeriod(statsRange);
            const base = {};
            if (period.start) base.start = period.start;
            base.end = period.end;
            const total = await statsApi(code, token, 'stats/total', base);
            await statsPause(300);
            const hits = await statsApi(code, token, 'stats/hits', Object.assign({}, base, { limit: 60, group: 'day' }));
            const extra = {};
            await statsPause(300);
            try { extra.paths = await statsApi(code, token, 'stats/paths', Object.assign({}, base, { limit: 500 })); } catch (e) { extra.paths = { stats: [] }; }
            for (const pg of ['toprefs', 'browsers', 'systems', 'sizes', 'locations', 'languages']) {
                await statsPause(300);
                try { extra[pg] = await statsApi(code, token, 'stats/' + pg, Object.assign({}, base, { limit: 15 })); }
                catch (e) { extra[pg] = { stats: [], error: e.message }; }
            }
            statsData = { total, hits, extra, range: statsRange, fetchedAt: Date.now() };
            statsFetchedAt = Date.now();
            statsAutoRequested = true;
        } catch (e) {
            statsError = 'Не удалось загрузить статистику: ' + (e && e.message ? e.message : 'ошибка сети') + '. Проверьте API-токен (GoatCounter → меню пользователя → API), код счётчика и что сайт открыт по HTTPS или localhost.';
        }
        statsLoading = false;
        renderEditor();
    };

    const scheduleStatsAutoLoad = () => {
        if (statsAutoRequested || currentPage !== 'stats') return;
        if (!getStatsCode() || !getStatsToken() || statsData || statsLoading || statsError) return;
        statsAutoRequested = true;
        setTimeout(() => { if (currentPage === 'stats' && !statsLoading && !statsData && !statsError) loadStats(); }, 100);
    };

    const downloadStatsJson = () => {
        if (!statsData) { window.ObrazToast && window.ObrazToast.show('Сначала загрузите статистику'); return; }
        const blob = new Blob([JSON.stringify(statsData, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'statistika-sayta-' + new Date().toISOString().slice(0, 10) + '.json';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    };

    const statsBars = (rows, opts) => {
        const list = (rows || []).filter(x => x && (x.name || x.path) && x.count != null).slice(0, (opts && opts.limit) || 12);
        if (!list.length) return '<p class="admin-hint">Нет данных за выбранный период.</p>';
        const max = Math.max.apply(null, list.map(x => Number(x.count) || 0)) || 1;
        return `<div class="admin-bars">${list.map(x => {
            const name = String(x.name || x.path || '');
            const count = Number(x.count) || 0;
            const pct = Math.max(3, Math.round(count / max * 100));
            return `<div class="admin-bar-row" title="${esc(name)} — ${count}">
                <span class="admin-bar-name">${esc(name)}</span>
                <span class="admin-bar-track"><span class="admin-bar-fill" style="width:${pct}%"></span></span>
                <span class="admin-bar-val">${count}</span>
            </div>`;
        }).join('')}</div>`;
    };

    const statsDaysChart = (stats) => {
        const days = (stats || []).filter(s => s && s.day).map(s => ({ day: s.day, count: Number(s.daily || s.weekly || s.monthly || s.count || 0) }));
        if (!days.length) return '';
        const cut = days.slice(-30);
        const max = Math.max.apply(null, cut.map(d => d.count)) || 1;
        return `<div class="admin-chart" role="img" aria-label="Посещения по дням">${cut.map(d => {
            const h = Math.max(4, Math.round(d.count / max * 100));
            let label = d.day.slice(5);
            try { label = new Date(d.day + 'T00:00:00').toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }); } catch (e) {}
            return `<span class="admin-chart__col" title="${esc(d.day)} — ${d.count}"><span class="admin-chart__bar" style="height:${h}%"></span><span class="admin-chart__label">${esc(label)}</span></span>`;
        }).join('')}</div>`;
    };

    const renderStatsData = () => {
        if (statsLoading) return '<p class="admin-hint">Загружаю данные из GoatCounter…</p>';
        if (statsError) return `<p class="admin-warn" style="margin:0;">${esc(statsError)}</p>`;
        if (!statsData) return '<p class="admin-hint">Нажмите «Загрузить статистику», чтобы получить данные из GoatCounter.</p>';
        const t = statsData.total || {};
        const hits = (statsData.hits && statsData.hits.hits) || [];
        const isEv = (h) => h && (h.event || String(h.path || '').indexOf('event/') === 0);
        const events = hits.filter(isEv);
        const pages = hits.filter(h => !isEv(h));
        const ex = (k) => (statsData.extra && statsData.extra[k] && statsData.extra[k].stats) || [];
        const when = new Date(statsData.fetchedAt).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
        const periodLabels = { today: 'сегодня', '7d': '7 дней', '30d': '30 дней', all: 'всё время' };
        // Цели: считаем события GoatCounter (path = event/<имя>)
        const evMap = {};
        const addEventRow = (h) => {
            if (!h) return;
            const raw = String(h.path || h.name || '');
            if (raw.indexOf('event/') !== 0) return;
            const key = raw.slice(6).split('/')[0];
            evMap[key] = (evMap[key] || 0) + (Number(h.count) || 0);
        };
        hits.forEach(addEventRow);
        const pathStats = (statsData.extra && statsData.extra.paths && statsData.extra.paths.stats) || [];
        pathStats.forEach(addEventRow);
        const GOALS = [
            { key: 'form-request', label: 'Заявка с формы на сайте', hint: 'отправка контактной формы' },
            { key: 'chat-lead-sent', label: 'Заявка из чата', hint: 'карточка заявки в помощнике' },
            { key: 'form-review', label: 'Отзыв с формы', hint: 'отправка формы отзыва' },
            { key: 'event-signup', label: 'Запись на событие', hint: 'кнопка «Записаться» в календаре' },
            { key: 'cta-signup', label: 'Клики по кнопкам записи', hint: '«Записаться», «Обсудить» и др.' },
            { key: 'cta-review', label: 'Клики «Оставить отзыв»', hint: 'переход к форме отзыва' },
            { key: 'contact-telegram', label: 'Клик по Telegram', hint: 'переход в мессенджер' },
            { key: 'contact-whatsapp', label: 'Клик по WhatsApp', hint: 'переход в мессенджер' },
            { key: 'contact-email', label: 'Клик по e-mail', hint: 'mailto-ссылка' },
            { key: 'doc-open', label: 'Открытие документов', hint: 'просмотр правовых документов' },
            { key: 'chat-open', label: 'Открытие чата', hint: 'пузырь или кнопка в нижней панели' },
            { key: 'search-open', label: 'Открытие поиска', hint: 'шапка, панель или Ctrl+K' }
        ];
        const goalsTotal = GOALS.reduce((s, g) => s + (evMap[g.key] || 0), 0);
        const goalsHtml = `<div class="admin-panel"><h3 class="admin-panel__title">Цели: заявки, обращения и записи</h3>
            <p class="admin-hint" style="margin-top:0;">События GoatCounter за период «${esc(periodLabels[statsData.range] || statsData.range)}». Всего целевых действий: <strong>${goalsTotal}</strong>.</p>
            <div class="admin-goals">${GOALS.map(g => {
                const c = evMap[g.key] || 0;
                return `<div class="admin-goal"><span class="admin-goal__label"><strong>${esc(g.label)}</strong><small>${esc(g.hint)}</small></span><span class="admin-goal__val">${c}</span></div>`;
            }).join('')}</div>
            <p class="admin-hint">События отправляются в GoatCounter как <code>event/…</code>. Чтобы цифры появились, должен быть указан код счётчика и посетители должны пользоваться сайтом.</p>
        </div>`;
        return `
            <p class="admin-hint" style="margin-top:0;">Данные GoatCounter на ${esc(when)} · период: ${esc(periodLabels[statsData.range] || statsData.range)}.</p>
            <div class="admin-stats admin-stats--4">
                <div class="admin-stat"><span class="admin-stat__num">${Number(t.total || 0)}</span><span class="admin-stat__label">Просмотров и событий</span><span class="admin-stat__hint">включая события</span></div>
                <div class="admin-stat"><span class="admin-stat__num">${Number(t.total_events || 0)}</span><span class="admin-stat__label">Событий</span><span class="admin-stat__hint">клики, формы, чат и др.</span></div>
                <div class="admin-stat"><span class="admin-stat__num">${pages.length}</span><span class="admin-stat__label">Страниц с просмотрами</span><span class="admin-stat__hint">в топе за период</span></div>
                <div class="admin-stat"><span class="admin-stat__num">${events.length}</span><span class="admin-stat__label">Видов событий</span><span class="admin-stat__hint">в топе за период</span></div>
            </div>
            ${statsDaysChart(t.stats) ? `<div class="admin-panel"><h3 class="admin-panel__title">Посещения по дням</h3>${statsDaysChart(t.stats)}</div>` : ''}
            ${goalsHtml}
            <div class="admin-two-col">
                <div class="admin-panel"><h3 class="admin-panel__title">Страницы</h3>${statsBars(pages.map(h => ({ name: (h.title ? h.title + ' — ' : '') + h.path, count: h.count })), { limit: 15 })}</div>
                <div class="admin-panel"><h3 class="admin-panel__title">События</h3>${statsBars(events.map(h => ({ name: String(h.path || '').replace(/^event\//, ''), count: h.count })), { limit: 15 })}</div>
                <div class="admin-panel"><h3 class="admin-panel__title">Источники переходов</h3>${statsBars(ex('toprefs'))}</div>
                <div class="admin-panel"><h3 class="admin-panel__title">Браузеры</h3>${statsBars(ex('browsers'))}</div>
                <div class="admin-panel"><h3 class="admin-panel__title">Операционные системы</h3>${statsBars(ex('systems'))}</div>
                <div class="admin-panel"><h3 class="admin-panel__title">Ширина экрана</h3>${statsBars(ex('sizes'))}</div>
                <div class="admin-panel"><h3 class="admin-panel__title">Страны</h3>${statsBars(ex('locations'))}</div>
                <div class="admin-panel"><h3 class="admin-panel__title">Языки</h3>${statsBars(ex('languages'))}</div>
            </div>`;
    };

    const buildStatsHtml = () => {
        const d = adminData || {};
        const code = getStatsCode();
        const token = getStatsToken();
        const reviews = (d.reviewsPage && d.reviewsPage.items) || [];
        const published = reviews.filter(r => !r.status || r.status === 'published').length;
        const reqs = loadRequests();
        const counts = [
            [(d.directions && d.directions.items || []).length, 'Направлений'],
            [(d.services && d.services.items || []).length, 'Услуг'],
            [(d.process && d.process.steps || []).length, 'Шагов процесса'],
            [(d.quiz && d.quiz.questions || []).length, 'Вопросов навигатора'],
            [(d.faq && d.faq.items || []).length, 'Вопросов FAQ'],
            [((d.journalPage && d.journalPage.items) || []).length, 'Статей журнала'],
            [published, 'Опубликовано отзывов'],
            [reviews.length - published, 'Отзывов на модерации'],
            [((d.documentsPage && d.documentsPage.docs) || []).length, 'Документов'],
            [reqs.length, 'Заявок в этом браузере']
        ];
        const ranges = [{ id: 'today', label: 'Сегодня' }, { id: '7d', label: '7 дней' }, { id: '30d', label: '30 дней' }, { id: 'all', label: 'Всё время' }];
        return `
            <div class="admin-overview admin-stats-page">
                <div class="admin-overview__head">
                    <div>
                        <h2 class="admin-overview__title">Статистика</h2>
                        <p class="admin-overview__sub">Всё, что можно собрать по сайту: контент, посещаемость, источники, устройства, география и события.</p>
                    </div>
                    <div class="admin-overview__actions">
                        <button type="button" class="btn btn--primary" data-stats-action="load">${statsLoading ? 'Загружаю…' : 'Загрузить статистику'}</button>
                        <button type="button" class="btn btn--ghost" data-stats-action="download">Скачать JSON</button>
                    </div>
                </div>
                <div class="admin-panel">
                    <h3 class="admin-panel__title">Контент сайта</h3>
                    <div class="admin-stats">
                        ${counts.map(([n, l]) => `<div class="admin-stat"><span class="admin-stat__num">${n}</span><span class="admin-stat__label">${esc(l)}</span></div>`).join('')}
                    </div>
                </div>
                <div class="admin-panel">
                    <h3 class="admin-panel__title">Аналитика посещений и событий (GoatCounter)</h3>
                    ${!code ? '<p class="admin-warn" style="margin-top:0;">Код счётчика не задан. Укажите его в «Публикация и настройки» → «Сайт и контакты» (поле «Код счётчика GoatCounter»), сохраните и опубликуйте сайт.</p>' : `<p class="admin-hint" style="margin-top:0;">Счётчик активен: <strong>${esc(code)}.goatcounter.com</strong>. Что собирается: просмотры страниц, события (клики по Telegram/WhatsApp/e-mail/телефону, кнопкам записи, чату, поиску, документам, FAQ, отправке форм, прохождению навигатора, переключению темы, «поделиться»), источники переходов, браузеры, ОС, ширина экрана, страны и языки. Без cookie и без хранения IP.</p>`}
                    <label class="form__label">API-токен GoatCounter для админки (хранится только в этом браузере и не публикуется)<input type="password" id="statsTokenInput" class="form__input" value="${esc(token)}" placeholder="Вставьте токен из GoatCounter → меню пользователя → API" autocomplete="off"></label>
                    <div class="admin-settings__row">
                        <button type="button" class="btn btn--ghost" data-stats-action="save-token">Сохранить токен</button>
                    </div>
                    <p class="admin-hint">Как получить токен: войдите в свой счётчик на goatcounter.com → меню пользователя (справа сверху) → <strong>API</strong> → создайте ключ и скопируйте его сюда. Токен нужен только для чтения статистики в админке.</p>
                    <div class="admin-range" role="group" aria-label="Период статистики">
                        ${ranges.map(r => `<button type="button" class="admin-range__btn ${statsRange === r.id ? 'is-active' : ''}" data-stats-range="${r.id}">${r.label}</button>`).join('')}
                    </div>
                    ${renderStatsData()}
                </div>
            </div>`;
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
                        <button type="button" class="btn btn--ghost" data-pub-action="site-check">Проверить сайт</button>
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
                ${siteCheckRunning ? '<div class="admin-panel"><p class="admin-hint">Проверяю сайт…</p></div>' : ''}
                ${siteCheckResults ? `<div class="admin-panel"><h3 class="admin-panel__title">Результат проверки сайта</h3>${renderSiteCheckResults()}</div>` : ''}
                <div class="admin-panel">
                    <h3 class="admin-panel__title">История версий <span class="admin-hint">(последние 10 снимков)</span></h3>
                    ${renderVersionsList()}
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
                    <div class="admin-check-row">
                        <label class="admin-check"><input type="checkbox" id="pubShowToken"> Показать токен</label>
                        <label class="admin-check"><input type="checkbox" id="pubRememberToken" ${cfg.rememberToken ? 'checked' : ''}> Запомнить токен на этом устройстве</label>
                    </div>
                    <p class="admin-hint">По умолчанию токен хранится только до закрытия браузера (sessionStorage) и не попадает на сайт.</p>
                    <p class="admin-hint">Где взять: GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token. Repository access: только <strong>${esc(cfg.owner)}/${esc(cfg.repo)}</strong>. Permissions → Repository permissions → <strong>Contents: Read and write</strong>. Скопируйте токен и вставьте сюда.</p>
                    <div class="admin-settings__row">
                        <button type="button" class="btn btn--ghost" data-pub-action="save-token">Сохранить настройки</button>
                        <button type="button" class="btn btn--ghost" data-pub-action="check">Проверить доступ</button>
                        <button type="button" class="btn btn--primary" data-pub-action="publish">Опубликовать на сайте</button>
                        <button type="button" class="btn btn--ghost" data-pub-action="download">Скачать data.json</button>
                    </div>
                    <div id="pubStatus" class="admin-pub-status">${meta && meta.updatedAt ? 'На сайте версия от ' + esc(fmtDate(meta.updatedAt)) : ''}${cfg.lastCommit ? ' · последний коммит ' + esc(cfg.lastCommit) : ''}</div>
                    <p class="admin-hint">Запасной вариант без токена: «Скачать data.json», затем на GitHub открыть файл <code>data.json</code> → «Edit» → вставить содержимое скачанного файла → Commit changes. Через 1–2 минуты сайт обновится для всех.</p>
                    <label class="admin-check"><input type="checkbox" id="hideAdminTrigger" ${localStorage.getItem(HIDE_TRIGGER_KEY) === '1' ? 'checked' : ''}> Скрыть кнопку входа (⚙) на страницах сайта</label>
                    <p class="admin-hint">Если кнопка скрыта, админка открывается сочетанием <kbd>Ctrl + Shift + A</kbd> или ссылкой <code>?admin=1</code> / <code>?edit=1</code>.</p>
                </section>
                <section class="admin-panel">
                    <h3 class="admin-panel__title">Доставка заявок и отзывов</h3>
                    <p class="admin-note" style="margin-top:0;">Эти поля сохраняются в data.json и публикуются вместе с сайтом. Формы отправляют заявки на указанный e-mail через FormSubmit или на ваш webhook.</p>
                    <label class="form__label">E-mail для заявок (FormSubmit)<input type="email" class="form__input" data-bind="site.formEmail" value="${esc(site.formEmail || '')}" placeholder="name@example.ru"></label>
                    <label class="form__label">Webhook URL (Google Apps Script, Cloudflare Worker, Make и т.п.)<input type="url" class="form__input" data-bind="site.webhookUrl" value="${esc(site.webhookUrl || '')}" placeholder="https://…"></label>
                    <label class="form__label">URL чтения заявок и отзывов (JSON, необязательно)<input type="url" class="form__input" data-bind="site.inboxUrl" value="${esc(site.inboxUrl || '')}" placeholder="https://script.google.com/macros/s/…/exec"></label>
                    <p class="admin-hint">FormSubmit при первой отправке пришлёт на e-mail письмо активации — подтвердите его, и заявки начнут приходить. Webhook получает POST с JSON: _type (request/review), name, contact, message и т.д. Если указан URL чтения, админка умеет забирать заявки и отзывы с сервера (Google Таблица/Telegram-прокси).</p>
                    <div class="admin-settings__row">
                        <button type="button" class="btn btn--ghost" data-pub-action="copy-script">Скопировать шаблон скрипта (Telegram + Google Таблица)</button>
                    </div>
                    <p class="admin-hint">Шаблон Google Apps Script: принимает заявки (<code>doPost</code>), пишет в таблицу, отправляет в Telegram и отдаёт список для админки (<code>doGet</code>). Вставьте его в Apps Script, укажите токен бота и chat_id, разверните как веб-приложение (доступ «всем») и вставьте URL сюда.</p>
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

    const toLocalInput = (iso) => {
        if (!iso) return '';
        const dt = new Date(iso);
        if (isNaN(dt.getTime())) return '';
        const pad = (n) => String(n).padStart(2, '0');
        return dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate()) + 'T' + pad(dt.getHours()) + ':' + pad(dt.getMinutes());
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
                { id: 'events', label: 'События' },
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
                    <label class="form__label">Фото (URL)<input type="text" class="form__input" data-bind="hero.photo" value="${esc(adminData.hero.photo)}">
                        <button type="button" class="admin-link-btn" data-open-media="hero.photo">Выбрать из медиатеки или загрузить новое</button>
                    </label>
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
            } else if (currentSection === 'events') {
                if (!adminData.events) adminData.events = { eyebrow: 'События', title: 'Ближайшие вебинары и профпробы', text: '', emptyText: '', items: [] };
                const ev = adminData.events;
                if (!Array.isArray(ev.items)) ev.items = [];
                html += `
                    <label class="form__label">Плашка<input type="text" class="form__input" data-bind="events.eyebrow" value="${esc(ev.eyebrow || '')}"></label>
                    <label class="form__label">Заголовок<input type="text" class="form__input" data-bind="events.title" value="${esc(ev.title || '')}"></label>
                    <label class="form__label">Описание<textarea class="form__input" rows="2" data-bind="events.text">${esc(ev.text || '')}</textarea></label>
                    <label class="form__label">Текст, когда событий нет<textarea class="form__input" rows="2" data-bind="events.emptyText">${esc(ev.emptyText || '')}</textarea></label>
                    <p class="admin-hint">Прошедшие события скрываются с сайта автоматически. Кнопка «Записаться» подставляет название события в форму заявки.</p>
                `;
                ev.items.forEach((item, i) => {
                    html += `
                        <div class="admin-card-item" draggable="true" data-arr="events.items" data-idx="${i}">
                            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                                <span class="admin-card-item__handle">☰</span>
                                <strong style="flex:1;">Событие ${i+1}</strong>
                                <div class="admin-card-item__actions">
                                    <button data-move="up" data-arr="events.items" data-idx="${i}">↑</button>
                                    <button data-move="down" data-arr="events.items" data-idx="${i}">↓</button>
                                    <button class="admin-btn-del" data-del="events.items.${i}">✕</button>
                                </div>
                            </div>
                            <label class="form__label">Дата и время<input type="datetime-local" class="form__input" data-bind-iso="events.items.${i}.date" value="${esc(toLocalInput(item.date))}"></label>
                            <label class="form__label">Название<input type="text" class="form__input" data-bind="events.items.${i}.title" value="${esc(item.title || '')}"></label>
                            <label class="form__label">Описание<textarea class="form__input" rows="3" data-bind="events.items.${i}.text">${esc(item.text || '')}</textarea></label>
                            <label class="form__label">Формат (например, «Онлайн · Zoom»)<input type="text" class="form__input" data-bind="events.items.${i}.format" value="${esc(item.format || '')}"></label>
                            <label class="form__label">Длительность<input type="text" class="form__input" data-bind="events.items.${i}.duration" value="${esc(item.duration || '')}" placeholder="60 мин"></label>
                            <label class="form__label">Стоимость<input type="text" class="form__input" data-bind="events.items.${i}.price" value="${esc(item.price || '')}" placeholder="Бесплатно"></label>
                            <label class="form__label">Текст кнопки<input type="text" class="form__input" data-bind="events.items.${i}.ctaLabel" value="${esc(item.ctaLabel || '')}" placeholder="Записаться"></label>
                        </div>
                    `;
                });
                html += `<button class="btn btn--ghost" data-add="events.items" data-add-template='{"date":"","title":"Новое событие","text":"","format":"Онлайн","duration":"60 мин","price":"Бесплатно","ctaLabel":"Записаться","status":"published"}' style="width:100%;">+ Добавить событие</button>`;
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
                    <label class="form__label">Код счётчика GoatCounter (необязательно)<input type="text" class="form__input" data-bind="site.goatcounter" value="${esc(adminData.site.goatcounter || '')}" placeholder="например, absolom"></label>
                    <p class="admin-hint">Код — это поддомен из адреса счётчика на goatcounter.com: например, <strong>absolom</strong> из <span>https://absolom.goatcounter.com</span>. Счётчик подключается только после нажатия «Опубликовать на сайте» и работает у всех посетителей. Если поле пустое — аналитика не загружается. Свой счётчик можно бесплатно создать на goatcounter.com.</p>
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
            if (!Array.isArray(adminData.aboutPage.certificates)) adminData.aboutPage.certificates = [];
            html += `
                <div class="admin-panel" style="margin-top:8px;">
                    <h3 class="admin-panel__title">Сертификаты и дипломы</h3>
                    <p class="admin-hint" style="margin-top:0;">Блок на странице «О себе». Файлы загружаются в репозиторий (assets/images/) и автоматически сжимаются до 1600px. Можно добавить сколько угодно сертификатов.</p>
                    <label class="form__label">Плашка<input type="text" class="form__input" data-bind="aboutPage.certificatesEyebrow" value="${esc(adminData.aboutPage.certificatesEyebrow || '')}"></label>
                    <label class="form__label">Заголовок<input type="text" class="form__input" data-bind="aboutPage.certificatesTitle" value="${esc(adminData.aboutPage.certificatesTitle || '')}"></label>
                    <label class="form__label">Описание<textarea class="form__input" rows="2" data-bind="aboutPage.certificatesText">${esc(adminData.aboutPage.certificatesText || '')}</textarea></label>
                </div>
            `;
            adminData.aboutPage.certificates.forEach((c, i) => {
                html += `
                    <div class="admin-card-item" draggable="true" data-arr="aboutPage.certificates" data-idx="${i}">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                            <span class="admin-card-item__handle">☰</span>
                            <strong style="flex:1;">Сертификат ${i+1}</strong>
                            <div class="admin-card-item__actions">
                                <button data-move="up" data-arr="aboutPage.certificates" data-idx="${i}">↑</button>
                                <button data-move="down" data-arr="aboutPage.certificates" data-idx="${i}">↓</button>
                                <button class="admin-btn-del" data-del="aboutPage.certificates.${i}">✕</button>
                            </div>
                        </div>
                        <label class="form__label">Название<input type="text" class="form__input" data-bind="aboutPage.certificates.${i}.title" value="${esc(c.title || '')}"></label>
                        <label class="form__label">Кто выдал<input type="text" class="form__input" data-bind="aboutPage.certificates.${i}.issuer" value="${esc(c.issuer || '')}"></label>
                        <label class="form__label">Год<input type="text" class="form__input" data-bind="aboutPage.certificates.${i}.year" value="${esc(c.year || '')}"></label>
                        <label class="form__label">Изображение (URL)<input type="text" class="form__input" data-bind="aboutPage.certificates.${i}.image" value="${esc(c.image || '')}" placeholder="assets/images/…">
                            <button type="button" class="admin-link-btn" data-open-media="aboutPage.certificates.${i}.image">Загрузить или выбрать изображение</button>
                        </label>
                    </div>
                `;
            });
            html += `<button class="btn btn--ghost" data-add="aboutPage.certificates" data-add-template='{"title":"Сертификат","issuer":"","year":"","image":""}' style="width:100%;">+ Добавить сертификат</button>`;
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
                        <label class="form__label">Обложка (URL, необязательно)<input type="text" class="form__input" data-bind="journalPage.items.${i}.cover" value="${esc(item.cover || '')}" placeholder="assets/images/…">
                            <button type="button" class="admin-link-btn" data-open-media="journalPage.items.${i}.cover">Выбрать из медиатеки</button>
                        </label>
                        <label class="form__label">Краткое описание<textarea class="form__input" rows="2" data-bind="journalPage.items.${i}.excerpt">${esc(item.excerpt)}</textarea></label>
                        <label class="form__label">Полный текст<textarea class="form__input" rows="6" data-bind="journalPage.items.${i}.body">${esc(item.body || '')}</textarea></label>
                    </div>
                `;
            });
            html += `<div class="admin-split-buttons">
                <button class="btn btn--ghost" data-add="journalPage.items" data-add-template='{"date":"Дата","title":"Новая статья","excerpt":"Описание","body":""}'>+ Пустая статья</button>
                <button class="btn btn--ghost" data-add="journalPage.items" data-add-template='{"date":"Дата","title":"Полезная статья: как выбрать вуз","excerpt":"Коротко о главном: о чём статья и кому она поможет.","body":"Введение\n\nПроблема\n\nПошаговый план\n1. Первый шаг\n2. Второй шаг\n3. Третий шаг\n\nЧастые ошибки\n\nЧто делать дальше"}'>+ Шаблон «Полезная статья»</button>
                <button class="btn btn--ghost" data-add="journalPage.items" data-add-template='{"date":"Дата","title":"Кейс: как клиент нашёл своё направление","excerpt":"Ситуация, что делали и к какому результату пришли.","body":"Ситуация\n\nС чего начали\n\nЧто делали на консультациях\n\nРезультат\n\nВывод"}'>+ Шаблон «Кейс»</button>
            </div>`;
        } else if (currentPage === 'reviews') {
            const pendingIdx = [];
            (adminData.reviewsPage.items || []).forEach((it, i) => { if (it.status === 'pending') pendingIdx.push(i); });
            const inboxDone = readInboxDone();
            const inboxReviews = inboxItems.map((it, i) => ({ it, i })).filter(x => x.it._kind === 'review' && !inboxDone.includes(x.it._key));
            if (pendingIdx.length || inboxReviews.length) {
                html += `<div class="admin-panel admin-moderation"><h3 class="admin-panel__title">Очередь модерации</h3>`;
                pendingIdx.forEach((i) => {
                    const it = adminData.reviewsPage.items[i];
                    html += `<div class="admin-mod-item"><div><strong>${esc(it.name || 'Без имени')}</strong> <span class="admin-pending-badge">на модерации</span><p class="admin-hint">${esc((it.text || '').slice(0, 160))}</p></div><div class="admin-mod-actions"><button type="button" class="btn btn--primary admin-tool-btn" data-review-set="published" data-review-idx="${i}">Опубликовать</button><button type="button" class="btn btn--ghost admin-tool-btn" data-review-set="rejected" data-review-idx="${i}">Отклонить</button></div></div>`;
                });
                inboxReviews.forEach(({ it, i }) => {
                    html += `<div class="admin-mod-item"><div><strong>${esc(it.name || 'Без имени')}</strong> <span class="admin-pending-badge">с сервера</span><p class="admin-hint">${esc((it.text || '').slice(0, 160))}</p></div><div class="admin-mod-actions"><button type="button" class="btn btn--primary admin-tool-btn" data-inbox-review-set="publish" data-inbox-idx="${i}">Опубликовать</button><button type="button" class="btn btn--ghost admin-tool-btn" data-inbox-review-set="reject" data-inbox-idx="${i}">Отклонить</button></div></div>`;
                });
                html += `</div>`;
            }
            html += `<label class="form__label">Заголовок страницы<input type="text" class="form__input" data-bind="reviewsPage.title" value="${esc(adminData.reviewsPage.title)}"></label>`;
            html += `<label class="form__label">Описание<textarea class="form__input" rows="2" data-bind="reviewsPage.text">${esc(adminData.reviewsPage.text)}</textarea></label>`;
            html += `<button type="button" class="btn btn--ghost" id="adminReviewInvite" style="width:100%;">🔗 Скопировать ссылку-приглашение для отзыва</button>`;
            html += `<button type="button" class="btn btn--ghost" data-pub-action="fetch-inbox" style="width:100%;">Обновить отзывы с сервера</button>`;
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
                const status = item.status || 'published';
                const badge = status === 'pending' ? '<span class="admin-pending-badge">на модерации</span>' : (status === 'rejected' ? '<span class="admin-pending-badge">отклонён</span>' : '');
                html += `
                    <div class="admin-card-item" draggable="true" data-arr="reviewsPage.items" data-idx="${i}">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                            <span class="admin-card-item__handle">☰</span>
                            <strong style="flex:1;">Отзыв ${i+1} ${badge}</strong>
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
                        <label class="form__label">Ответ на отзыв (показывается на сайте под отзывом)<textarea class="form__input" rows="2" data-bind="reviewsPage.items.${i}.reply">${esc(item.reply || '')}</textarea></label>
                        <label class="form__label">Статус<select class="form__input" data-bind="reviewsPage.items.${i}.status">
                            <option value="published" ${status === 'published' ? 'selected' : ''}>Опубликован</option>
                            <option value="pending" ${status === 'pending' ? 'selected' : ''}>На модерации (скрыт с сайта)</option>
                            <option value="rejected" ${status === 'rejected' ? 'selected' : ''}>Отклонён (скрыт с сайта)</option>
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
            const inboxUrl = String(site.inboxUrl || '').trim();
            const inboxMeta = readInboxMeta();
            const inboxDone = readInboxDone();
            const doneSet = new Set(inboxDone);
            const serverReqs = inboxItems.map((it, i) => ({ it, i })).filter(x => x.it._kind === 'request' && !doneSet.has(x.it._key));
            html += `<div class="admin-note">${deliveryOn
                ? 'Заявки со всех устройств приходят на ' + esc(site.formEmail || site.email) + (site.webhookUrl ? ' и ваш webhook' : '') + '.'
                : '⚠ Доставка заявок не настроена — заявки с других устройств до вас не дойдут. Укажите e-mail для заявок или webhook в «Публикация и настройки».'}</div>`;
            html += `<div class="admin-req-toolbar">
                <input type="search" id="adminReqSearch" class="form__input" placeholder="Поиск по заявкам…" value="${esc(requestQuery)}">
                <select id="adminReqFilter" class="form__input" style="width:auto;">
                    <option value="all" ${requestFilter === 'all' ? 'selected' : ''}>Все статусы</option>
                    <option value="new" ${requestFilter === 'new' ? 'selected' : ''}>Новые</option>
                    <option value="in_progress" ${requestFilter === 'in_progress' ? 'selected' : ''}>В работе</option>
                    <option value="done" ${requestFilter === 'done' ? 'selected' : ''}>Обработаны</option>
                </select>
                <select id="adminReqRole" class="form__input" style="width:auto;">
                    <option value="all" ${requestRole === 'all' ? 'selected' : ''}>Все роли</option>
                    <option value="parent" ${requestRole === 'parent' ? 'selected' : ''}>Родитель</option>
                    <option value="teen" ${requestRole === 'teen' ? 'selected' : ''}>Подросток</option>
                    <option value="student" ${requestRole === 'student' ? 'selected' : ''}>Студент</option>
                    <option value="adult" ${requestRole === 'adult' ? 'selected' : ''}>Взрослый</option>
                </select>
                <button type="button" class="btn btn--ghost admin-tool-btn" id="adminReqExport">Экспорт CSV</button>
                <button type="button" class="btn btn--ghost admin-tool-btn" data-pub-action="fetch-inbox">${inboxUrl ? 'Загрузить с сервера' : 'Настроить сервер'}</button>
                <span id="adminReqCount" class="admin-search-info"></span>
            </div>`;
            if (inboxUrl && inboxFetchedAt) {
                html += `<div class="admin-hint" style="margin:0;">Данные с сервера обновлены: ${esc(fmtDate(new Date(inboxFetchedAt).toISOString()))} · всего записей: ${inboxItems.length}</div>`;
            } else if (inboxUrl) {
                html += `<div class="admin-hint" style="margin:0;">Сервер опрашивается по кнопке «Загрузить с сервера».</div>`;
            }
            const stLabels = { new: 'Новая', in_progress: 'В работе', done: 'Обработана' };
            if (!reqs.length && !serverReqs.length) {
                html += `<div class="admin-empty">Пока нет заявок. Отправьте тестовую заявку с формы на сайте или загрузите данные с сервера.</div>`;
            }
            if (reqs.length) {
                html += `<h3 class="admin-panel__title" style="margin-top:4px;">С этого браузера (тестовые)</h3>`;
                reqs.forEach((r, i) => {
                    const when = r.ts ? new Date(r.ts).toLocaleString('ru-RU') : '';
                    const roleLabel = { parent: 'Родитель', teen: 'Подросток', student: 'Студент', adult: 'Взрослый' }[r.role] || r.role || '—';
                    const status = r.status || 'new';
                    html += `
                        <div class="admin-card-item admin-request" data-req-state="${esc(status)}" data-req-role="${esc(r.role || '')}">
                            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                                <div>
                                    <strong>${esc(r.name || 'Без имени')}</strong>
                                    <div class="admin-request__meta">${esc(when)} · ${esc(roleLabel)}</div>
                                </div>
                                <button class="admin-btn-del" data-del-request="${i}">Удалить</button>
                            </div>
                            <div class="admin-request__contact"><strong>Контакт:</strong> ${esc(r.contact || '—')} <button type="button" class="admin-link-btn" data-req-copy="${i}">копировать</button></div>
                            ${renderContactActions(r.name, r.contact)}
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
            if (serverReqs.length) {
                html += `<h3 class="admin-panel__title" style="margin-top:4px;">С сервера (все устройства)</h3>`;
                serverReqs.forEach(({ it, i }) => {
                    const meta = inboxMeta[it._key] || {};
                    const status = meta.status || 'new';
                    const when = it.ts ? new Date(it.ts).toLocaleString('ru-RU') : '';
                    const roleLabel = { parent: 'Родитель', teen: 'Подросток', student: 'Студент', adult: 'Взрослый' }[it.role] || it.role || '—';
                    html += `
                        <div class="admin-card-item admin-request admin-request--server" data-req-state="${esc(status)}" data-req-role="${esc(it.role || '')}">
                            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                                <div>
                                    <strong>${esc(it.name || 'Без имени')}</strong>
                                    <div class="admin-request__meta">${esc(when)} · ${esc(roleLabel)} · <span class="admin-pending-badge">с сервера</span></div>
                                </div>
                            </div>
                            <div class="admin-request__contact"><strong>Контакт:</strong> ${esc(it.contact || '—')} <button type="button" class="admin-link-btn" data-inbox-copy="${esc(it._key)}">копировать</button></div>
                            ${renderContactActions(it.name, it.contact)}
                            ${it.message ? `<div class="admin-request__msg">${esc(it.message)}</div>` : ''}
                            <div class="admin-req-row">
                                <label class="form__label" style="flex:1;">Статус
                                    <select class="form__input" data-inbox-req-status="${esc(it._key)}">
                                        ${Object.keys(stLabels).map(k => `<option value="${k}" ${status === k ? 'selected' : ''}>${stLabels[k]}</option>`).join('')}
                                    </select>
                                </label>
                                <label class="form__label" style="flex:1;">Заметка
                                    <input type="text" class="form__input" data-inbox-req-note="${esc(it._key)}" value="${esc(meta.note || '')}" placeholder="Например: договорились на вторник">
                                </label>
                            </div>
                        </div>
                    `;
                });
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
        } else if (currentPage === 'parents' || currentPage === 'teens') {
            const key = currentPage === 'parents' ? 'parentsPage' : 'teensPage';
            const pg = adminData[key] || {};
            html += `
                <label class="form__label">Плашка<input type="text" class="form__input" data-bind="${key}.eyebrow" value="${esc(pg.eyebrow || '')}"></label>
                <label class="form__label">Заголовок страницы<textarea class="form__input" rows="2" data-bind="${key}.title">${esc(pg.title || '')}</textarea></label>
                <label class="form__label">Подзаголовок<textarea class="form__input" rows="3" data-bind="${key}.text">${esc(pg.text || '')}</textarea></label>
                <label class="form__label">Заголовок блока «Ситуации»<input type="text" class="form__input" data-bind="${key}.cardsTitle" value="${esc(pg.cardsTitle || '')}"></label>
            `;
            (pg.cards || []).forEach((c, i) => {
                html += `
                    <div class="admin-card-item" draggable="true" data-arr="${key}.cards" data-idx="${i}">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                            <span class="admin-card-item__handle">☰</span>
                            <strong style="flex:1;">Карточка ${i+1}</strong>
                            <div class="admin-card-item__actions">
                                <button data-move="up" data-arr="${key}.cards" data-idx="${i}">↑</button>
                                <button data-move="down" data-arr="${key}.cards" data-idx="${i}">↓</button>
                                <button class="admin-btn-del" data-del="${key}.cards.${i}">✕</button>
                            </div>
                        </div>
                        <label class="form__label">Заголовок<input type="text" class="form__input" data-bind="${key}.cards.${i}.title" value="${esc(c.title)}"></label>
                        <label class="form__label">Текст<textarea class="form__input" rows="2" data-bind="${key}.cards.${i}.text">${esc(c.text)}</textarea></label>
                    </div>
                `;
            });
            html += `<button class="btn btn--ghost" data-add="${key}.cards" data-add-template='{"title":"Заголовок","text":"Описание"}' style="width:100%;">+ Добавить карточку</button>`;
            html += `<label class="form__label">Заголовок блока «Памятка»<input type="text" class="form__input" data-bind="${key}.listTitle" value="${esc(pg.listTitle || '')}"></label>`;
            html += `<label class="form__label">Пункты (по одному в строке)<textarea class="form__input" rows="6" data-bind="${key}.list">${esc((pg.list || []).join('\n'))}</textarea></label>`;
        } else if (currentPage === 'stats') {
            currentSection = 'stats';
            html += buildStatsHtml();
            scheduleStatsAutoLoad();
        } else if (currentPage === 'overview') {
            currentSection = 'overview';
            html += buildOverviewHtml();
        } else if (currentPage === 'settings') {
            currentSection = 'settings';
            html += buildSettingsHtml();
        } else if (currentPage === 'seo') {
            currentSection = 'seo';
            html += buildSeoHtml();
        } else if (currentPage === 'media') {
            currentSection = 'media';
            html += buildMediaHtml();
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

        formContainer.querySelectorAll('[data-seo-page]').forEach(btn => {
            btn.addEventListener('click', () => {
                seoPage = btn.dataset.seoPage;
                renderEditor();
            });
        });

        if (currentPage === 'media') {
            bindMediaControls(formContainer, false);
        }

        formContainer.querySelectorAll('[data-bind]').forEach(input => {
            input.addEventListener('input', (e) => {
                updateData(e.target.dataset.bind, e.target.value);
                if ((e.target.dataset.bind || '').startsWith('seo.pages.')) updateSeoCounters();
            });
            if (input.tagName === 'SELECT') {
                input.addEventListener('change', (e) => {
                    updateData(e.target.dataset.bind, e.target.value);
                });
            }
        });

        formContainer.querySelectorAll('[data-bind-iso]').forEach(input => {
            input.addEventListener('change', (e) => {
                const raw = e.target.value;
                if (!raw) { updateData(e.target.dataset.bindIso, ''); return; }
                const dt = new Date(raw);
                updateData(e.target.dataset.bindIso, isNaN(dt.getTime()) ? raw : dt.toISOString());
            });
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

        const servicePage = currentPage === 'overview' || currentPage === 'settings' || currentPage === 'requests' || currentPage === 'media' || currentPage === 'stats';
        if (searchRow) searchRow.style.display = servicePage ? 'none' : '';
        const globalBox = document.getElementById('adminGlobalResults');
        if (globalBox && servicePage) { globalBox.hidden = true; }
        const secResetBtn = document.getElementById('adminSectionReset');
        if (secResetBtn) secResetBtn.style.display = (servicePage || currentPage === 'seo') ? 'none' : '';
        applyFieldFilter();
        if (currentPage === 'requests') applyRequestFilter();
        if (currentPage === 'seo') updateSeoCounters();
        injectDuplicateButtons();
        updateRequestBadge();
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
        } else if (path === 'parentsPage.list' || path === 'teensPage.list') {
            setByPath(adminData, path, value.split('\n').map(s => s.trim()).filter(Boolean));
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
            } else if (currentSection === 'events') {
                const ev = d.events || {};
                const items = (ev.items || []).filter(it => it && it.title);
                html = block('События', `
                    <p class="pv-eyebrow">${esc(ev.eyebrow || '')}</p>
                    <h2 class="pv-title">${esc(ev.title || '')}</h2>
                    <p class="pv-text">${esc(ev.text || '')}</p>
                    ${items.length
                        ? items.map(it => {
                            let when = it.date || '—';
                            try { if (it.date) when = new Date(it.date).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); } catch (e) {}
                            return `<div class="pv-review"><span class="pv-tag">${esc(when)}</span><h4 class="pv-card__title">${esc(it.title || '')}</h4><p class="pv-card__text">${esc(it.text || '')}</p><div class="pv-muted">${esc([it.format, it.duration, it.price].filter(Boolean).join(' · '))}</div><span class="pv-chip">${esc(it.ctaLabel || 'Записаться')} →</span></div>`;
                        }).join('')
                        : `<p class="pv-muted">${esc(ev.emptyText || 'Ближайших событий пока нет.')}</p>`}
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
                ${(d.aboutPage.certificates || []).filter(c => c && (c.title || c.image)).length ? `
                    <h3 class="pv-h3">${esc(d.aboutPage.certificatesTitle || 'Сертификаты и дипломы')}</h3>
                    <p class="pv-text">${esc(d.aboutPage.certificatesText || '')}</p>
                    <div class="pv-grid">${(d.aboutPage.certificates || []).filter(c => c && (c.title || c.image)).map(c => `<div class="pv-card"><h4 class="pv-card__title">${esc(c.title || 'Сертификат')}</h4><p class="pv-card__text">${esc([c.issuer, c.year].filter(Boolean).join(' · '))}</p></div>`).join('')}</div>
                ` : ''}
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
        } else if (currentPage === 'seo') {
            const seoPages = (d.seo && d.seo.pages) || {};
            const cur = seoPages[seoPage] || {};
            html = block('SEO', `
                <h2 class="pv-title">${esc(cur.title || 'Без заголовка')}</h2>
                <p class="pv-text">${esc(cur.description || '')}</p>
                <p class="pv-muted">og:image — ${esc(cur.ogImage || 'не задана')}</p>
            `);
        } else if (currentPage === 'media') {
            html = block('Медиафайлы', `
                <h2 class="pv-title">Медиатека</h2>
                <p class="pv-text">Изображения из assets/images/. Загрузка и выбор — в левой колонке.</p>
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
        } else if (currentPage === 'parents' || currentPage === 'teens') {
            const pg = currentPage === 'parents' ? d.parentsPage : d.teensPage;
            html = block(currentPage === 'parents' ? 'Родителям' : 'Подросткам', `
                <p class="pv-eyebrow">${esc(pg.eyebrow || '')}</p>
                <h2 class="pv-title">${esc(pg.title || '')}</h2>
                <p class="pv-text">${esc(pg.text || '')}</p>
                <h3 class="pv-h3">${esc(pg.cardsTitle || '')}</h3>
                <div class="pv-grid">${(pg.cards || []).map(c => `<div class="pv-card"><h4 class="pv-card__title">${esc(c.title)}</h4><p class="pv-card__text">${esc(c.text)}</p></div>`).join('')}</div>
                <h3 class="pv-h3">${esc(pg.listTitle || '')}</h3>
                <ul class="pv-list">${(pg.list || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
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