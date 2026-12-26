(function () {
    const KEY = 'obraz_goatcounter_code';

    // Код счётчика — это поддомен из адреса вида https://<code>.goatcounter.com
    const normalize = (raw) => {
        let code = String(raw || '').trim().toLowerCase();
        code = code.replace(/^https?:\/\//, '').replace(/\.goatcounter\.com.*$/, '').replace(/\/.*$/, '');
        return /^[a-z0-9][a-z0-9-]{1,58}$/.test(code) ? code : '';
    };

    const getCode = () => {
        // Основной источник — опубликованные настройки сайта (site.goatcounter):
        // так счётчик работает у всех посетителей, а не только в браузере администратора.
        try {
            const d = window.ObrazStore && typeof window.ObrazStore.load === 'function' ? window.ObrazStore.load() : null;
            const fromData = normalize(d && d.site && d.site.goatcounter);
            if (fromData) return fromData;
        } catch (e) {}
        // Запасной вариант — код, сохранённый локально в этом браузере.
        try { return normalize(localStorage.getItem(KEY) || ''); } catch (e) { return ''; }
    };

    const setCode = (code) => {
        const clean = normalize(code);
        try { localStorage.setItem(KEY, clean); } catch (e) {}
        if (clean) injectCounter(clean);
    };

    let injectedCode = '';
    const injectCounter = (code) => {
        code = normalize(code);
        if (!code) return;
        const existing = document.querySelector('script[data-goatcounter]');
        if (existing) {
            if (injectedCode === code) return;
            existing.remove();
        }
        injectedCode = code;
        const s = document.createElement('script');
        s.async = true;
        s.setAttribute('data-goatcounter', `https://${code}.goatcounter.com/count`);
        s.src = 'https://gc.zgo.at/count.js';
        document.head.appendChild(s);
    };

    const fetchStats = async (code) => {
        code = normalize(code) || getCode();
        if (!code) return null;
        try {
            const r = await fetch(`https://${code}.goatcounter.com/api/v0/stats/hits?limit=10`, {
                headers: { 'Content-Type': 'application/json' }
            });
            if (!r.ok) return null;
            return await r.json();
        } catch (e) {
            return null;
        }
    };

    const init = () => {
        const code = getCode();
        if (code) injectCounter(code);
    };

    window.ObrazAnalytics = { getCode, setCode, fetchStats, injectCounter, normalize };
    document.addEventListener('DOMContentLoaded', init);
    // Данные сайта подгружаются асинхронно — если код пришёл позже, подключаем счётчик.
    window.addEventListener('obraz:data-changed', () => {
        const code = getCode();
        if (code && !document.querySelector('script[data-goatcounter]')) injectCounter(code);
    });
})();
