(function () {
    // Ленивая загрузка необязательных модулей: админка, поиск и чат грузятся только при первом обращении.
    // В простое подгружаются лишь лёгкие тосты и подсветка карточек (и чат на десктопе), чтобы не тратить трафик телефона.
    const inPreviewFrame = window.self !== window.top || new URLSearchParams(location.search).has('preview');
    const MODULES = [
        { key: 'toast', src: 'js/toast.js?v=3' },
        // В живом превью (iframe) и на ?preview=1 админка не нужна
        { key: 'admin', src: 'js/admin.js?v=23' },
        { key: 'search', src: 'js/search.js?v=7' },
        { key: 'chat', src: 'js/chatbot.js?v=13' },
        { key: 'spotlight', src: 'js/spotlight.js?v=2' }
    ].filter(m => !(m.key === 'admin' && inPreviewFrame));
    const byKey = {};
    MODULES.forEach(m => { byKey[m.key] = m; });

    const state = {};
    const loadModule = (key) => {
        const m = byKey[key];
        if (!m) return Promise.resolve(false);
        if (state[key]) return state[key];
        state[key] = new Promise((resolve) => {
            const s = document.createElement('script');
            s.src = m.src;
            s.async = false;
            s.onload = () => resolve(true);
            s.onerror = () => resolve(false);
            document.head.appendChild(s);
        });
        return state[key];
    };
    const load = (keys) => keys.reduce((p, k) => p.then(() => loadModule(k)), Promise.resolve());
    const loadAll = () => load(MODULES.map(m => m.key));

    // 1. В простое: тосты и подсветка карточек; на широком экране — ещё и чат (на телефоне чат открывается из нижней панели)
    let warmed = false;
    const warm = () => {
        if (warmed) return;
        warmed = true;
        load(['toast', 'spotlight']);
        try { if (window.matchMedia('(min-width: 769px)').matches) load(['chat']); } catch (e) {}
    };
    const scheduleWarm = () => {
        if ('requestIdleCallback' in window) requestIdleCallback(warm, { timeout: 700 });
        else setTimeout(warm, 350);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scheduleWarm, { once: true });
    else scheduleWarm();

    // 2. Первое касание/клик/клавиша — только крошечный toast (нужен для сообщений формам), без тяжёлых модулей
    const events = ['pointerdown', 'keydown', 'touchstart'];
    const onFirst = () => {
        events.forEach(ev => window.removeEventListener(ev, onFirst));
        load(['toast']);
    };
    events.forEach(ev => window.addEventListener(ev, onFirst, { passive: true }));

    // Кнопка входа в админку (⚙) есть сразу, а тяжёлый admin.js грузится только по клику
    if (!inPreviewFrame && !document.getElementById('adminTrigger')) {
        const trig = document.createElement('button');
        trig.className = 'admin-trigger';
        trig.id = 'adminTrigger';
        trig.type = 'button';
        trig.setAttribute('aria-label', 'Служебный вход');
        trig.textContent = '⚙';
        try { if (localStorage.getItem('obraz_admin_hide_trigger') === '1') trig.style.display = 'none'; } catch (e) {}
        document.body.appendChild(trig);
    }

    // 3. Поиск, чат и админка — при первом обращении
    document.addEventListener('click', (e) => {
        const t = e.target instanceof Element ? e.target : null;
        if (!t) return;

        if (t.closest('#searchTrigger') || t.closest('[data-mb="search"]')) {
            if (window.ObrazSearch) return;
            e.preventDefault();
            e.stopPropagation();
            load(['search', 'toast']).then(() => { if (window.ObrazSearch) window.ObrazSearch.open(); });
            return;
        }

        if (t.closest('[data-mb="chat"]')) {
            if (window.ObrazChat) return;
            load(['chat', 'toast']).then(() => { if (window.ObrazChat) window.ObrazChat.open(); });
            return;
        }

        if (t.closest('#adminTrigger')) {
            if (state.admin) return;
            e.preventDefault();
            e.stopPropagation();
            load(['admin', 'toast']).then(() => {
                const trigger = document.getElementById('adminTrigger');
                if (trigger) trigger.click();
            });
        }
    }, true);

    document.addEventListener('keydown', (e) => {
        const key = String(e.key || '').toLowerCase();
        if ((e.ctrlKey || e.metaKey) && key === 'k' && !window.ObrazSearch) {
            e.preventDefault();
            load(['search', 'toast']).then(() => { if (window.ObrazSearch) window.ObrazSearch.open(); });
            return;
        }
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && key === 'a' && !state.admin) {
            e.preventDefault();
            load(['admin', 'toast']).then(() => {
                const trigger = document.getElementById('adminTrigger');
                if (trigger) trigger.click();
            });
        }
    });

    // 4. Прямая ссылка на админку (?edit=1 / ?admin=1) — загружаем сразу
    try {
        const qp = new URLSearchParams(location.search);
        if (!inPreviewFrame && (qp.has('edit') || qp.get('admin') === '1')) {
            load(['admin', 'toast']);
        }
    } catch (e) {}

    window.ObrazLazy = { loadAll, load };
})();
