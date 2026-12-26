(function () {
    const KEY_PREFIX = 'scrollPos:';
    const path = window.location.pathname + window.location.search;

    if ('scrollRestoration' in history) {
        history.scrollRestoration = 'manual';
    }

    window.addEventListener('load', () => {
        const saved = sessionStorage.getItem(KEY_PREFIX + path);
        if (saved !== null) {
            const y = parseInt(saved, 10);
            if (!isNaN(y)) {
                requestAnimationFrame(() => {
                    window.scrollTo({ top: y, behavior: 'auto' });
                });
            }
        }
    });

    // Запись позиции не чаще раза в 400 мс — меньше работы на каждый кадр прокрутки (важно для телефонов)
    let lastWrite = 0;
    let timer = null;
    const write = () => {
        timer = null;
        const now = Date.now();
        if (now - lastWrite < 400) {
            timer = setTimeout(write, 400 - (now - lastWrite));
            return;
        }
        lastWrite = now;
        try { sessionStorage.setItem(KEY_PREFIX + path, String(window.scrollY | 0)); } catch (e) {}
    };
    window.addEventListener('scroll', () => { if (!timer) timer = setTimeout(write, 120); }, { passive: true });
    window.addEventListener('pagehide', () => {
        try { sessionStorage.setItem(KEY_PREFIX + path, String(window.scrollY | 0)); } catch (e) {}
    });
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
            try { sessionStorage.setItem(KEY_PREFIX + path, String(window.scrollY | 0)); } catch (e) {}
        }
    });
})();
