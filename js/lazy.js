(function () {
    // Ленивая загрузка необязательных модулей: админка, чат, поиск, тосты, подсветка карточек.
    // Основной контент страницы рисуется без них; скрипты догружаются в простое или при первом действии.
    const inPreviewFrame = window.self !== window.top || new URLSearchParams(location.search).has('preview');
    const MODULES = [
        { key: 'toast', src: 'js/toast.js?v=3' },
        // В живом превью (iframe) и на ?preview=1 админка не нужна
        { key: 'admin', src: 'js/admin.js?v=18' },
        { key: 'search', src: 'js/search.js?v=5' },
        { key: 'chat', src: 'js/chatbot.js?v=7' },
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

    let batchPromise = null;
    const loadAll = () => {
        if (batchPromise) return batchPromise;
        batchPromise = MODULES.reduce((p, m) => p.then(() => loadModule(m.key)), Promise.resolve());
        return batchPromise;
    };

    const load = (keys) => keys.reduce((p, k) => p.then(() => loadModule(k)), Promise.resolve());

    // 1. Прогрев после полной загрузки страницы — в простое, чтобы не мешать отрисовке
    const scheduleWarm = () => {
        if ('requestIdleCallback' in window) {
            requestIdleCallback(() => loadAll(), { timeout: 2000 });
        } else {
            setTimeout(loadAll, 1200);
        }
    };
    if (document.readyState === 'complete') scheduleWarm();
    else window.addEventListener('load', scheduleWarm, { once: true });

    // 2. Первое действие пользователя — грузим сразу, не дожидаясь idle
    const events = ['pointerdown', 'keydown', 'touchstart', 'wheel'];
    const onFirst = () => {
        events.forEach(ev => window.removeEventListener(ev, onFirst));
        loadAll();
    };
    events.forEach(ev => window.addEventListener(ev, onFirst, { passive: true }));

    // 3. Поиск и чат должны открыться даже если модуль ещё не загружен
    document.addEventListener('click', (e) => {
        const t = e.target instanceof Element ? e.target : null;
        if (!t) return;

        if (t.closest('#searchTrigger') && !window.ObrazSearch) {
            e.preventDefault();
            load(['search']).then(() => { if (window.ObrazSearch) window.ObrazSearch.open(); });
            return;
        }

        if (t.closest('[data-mb="chat"]')) {
            if (window.ObrazChat) return;
            load(['chat']).then(() => { if (window.ObrazChat) window.ObrazChat.open(); });
        }
    }, true);

    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'k' && !window.ObrazSearch) {
            e.preventDefault();
            load(['search']).then(() => { if (window.ObrazSearch) window.ObrazSearch.open(); });
        }
    });

    window.ObrazLazy = { loadAll, load };
})();
