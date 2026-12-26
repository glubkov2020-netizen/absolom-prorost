(function () {
    const KEY = 'obraz_goatcounter_code';
    const inPreview = window.self !== window.top || new URLSearchParams(location.search).has('preview');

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
        s.onload = flushQueue;
        document.head.appendChild(s);
    };

    // =========================================================
    // События (клики по кнопкам, формам, чату, документам и т.п.)
    // Отправляются в GoatCounter как события: path = event/<имя>
    // =========================================================
    const queue = [];
    const recent = {};
    const MAX_QUEUE = 40;

    const flushQueue = () => {
        if (!window.goatcounter || typeof window.goatcounter.count !== 'function') return;
        while (queue.length) {
            const ev = queue.shift();
            try { window.goatcounter.count({ path: ev.path, title: ev.title, event: true }); } catch (e) {}
        }
    };

    const event = (name, title) => {
        if (inPreview || !injectedCode) return;
        const clean = String(name || '').toLowerCase().replace(/^\/+/, '').replace(/[^a-z0-9_\/.-]+/g, '-').replace(/\/{2,}/g, '/').slice(0, 110);
        if (!clean) return;
        const now = Date.now();
        if (recent[clean] && now - recent[clean] < 1200) return;
        recent[clean] = now;
        const path = clean.startsWith('event/') ? clean : 'event/' + clean;
        if (queue.length >= MAX_QUEUE) queue.shift();
        queue.push({ path, title: String(title || clean).slice(0, 120) });
        flushQueue();
        // count.js мог ещё не успеть загрузиться — пробуем отправить ещё раз чуть позже
        setTimeout(flushQueue, 700);
        setTimeout(flushQueue, 2000);
    };

    const hostOf = (u) => {
        try { return new URL(u, location.href).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
    };

    const shortText = (el) => String((el && (el.getAttribute('aria-label') || el.textContent)) || '').replace(/\s+/g, ' ').trim().slice(0, 70);

    const onDocClick = (e) => {
        if (inPreview) return;
        const t = e.target instanceof Element ? e.target : null;
        if (!t) return;

        // Поиск и чат
        if (t.closest('[data-mb="chat"], #chatLauncher, [data-open-chat]')) { event('chat-open'); return; }
        if (t.closest('#searchTrigger, [data-mb="search"], [data-open-search]')) { event('search-open'); return; }
        if (t.closest('#themeSwitch')) { event('theme-toggle'); return; }
        // «Поделиться»
        if (t.closest('#journalShare, #journalShareTg, #journalShareWa, [data-share]')) { event('share-click'); return; }

        // Документы (карточки на странице «Документы» и ссылки на файлы)
        const docBtn = t.closest('.doc-item__btn, [data-doc], [data-open-doc]');
        if (docBtn) {
            const item = docBtn.closest('.doc-item');
            const title = item ? (item.querySelector('.doc-item__title, h3, strong')?.textContent || '').trim().slice(0, 70) : '';
            event('doc-open', title || 'document');
            return;
        }

        // FAQ
        if (t.closest('.faq__question, .faq__item summary, [data-faq-toggle]')) { event('faq-open'); return; }

        // Ссылки
        const a = t.closest('a[href]');
        if (a) {
            const href = a.getAttribute('href') || '';
            const txt = shortText(a);
            if (/^mailto:/i.test(href)) { event('contact-email', txt); return; }
            if (/^tel:/i.test(href)) { event('contact-phone', txt); return; }
            if (/(^|\/\/|\.)(t\.me|telegram\.me)\//i.test(href) || /^tg:/i.test(href)) { event('contact-telegram', txt); return; }
            if (/(wa\.me|api\.whatsapp\.com)/i.test(href) || /^whatsapp:/i.test(href)) { event('contact-whatsapp', txt); return; }
            if (href.indexOf('#contact') !== -1) { event('cta-signup', txt); return; }
            if (href.indexOf('assets/docs/') !== -1 || /\.pdf(\?|$)/i.test(href)) { event('doc-open', txt); return; }
            if (/^https?:/i.test(href)) {
                const h = hostOf(href);
                if (h && h !== location.hostname.replace(/^www\./, '')) { event('external-' + h.replace(/[^a-z0-9.-]+/g, '-'), txt); return; }
            }
        }

        // Кнопки без ссылки
        const btn = t.closest('button, [role="button"]');
        if (btn) {
            const txt = shortText(btn).toLowerCase();
            if (/записаться|обсудить|обсудим/.test(txt)) { event('cta-signup', shortText(btn)); return; }
            if (/оставить отзыв/.test(txt)) { event('cta-review', shortText(btn)); return; }
        }
    };

    const initListeners = () => {
        if (inPreview) return;
        document.addEventListener('click', onDocClick, true);
        document.addEventListener('keydown', (e) => {
            const key = String(e.key || '').toLowerCase();
            if ((e.ctrlKey || e.metaKey) && key === 'k') event('search-open');
        }, true);
        document.addEventListener('submit', (e) => {
            const f = e.target;
            if (!(f instanceof HTMLFormElement)) return;
            if (f.id === 'reviewForm') event('form-review');
            else if (f.id === 'contactForm') event('form-request');
            else if (f.id === 'chatForm') event('chat-message');
            else if (f.querySelector('textarea[name="message"]')) event('form-request');
        }, true);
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
        initListeners();
        const code = getCode();
        if (code) injectCounter(code);
    };

    window.ObrazAnalytics = { getCode, setCode, fetchStats, injectCounter, normalize, event };
    document.addEventListener('DOMContentLoaded', init);
    // Данные сайта подгружаются асинхронно — если код пришёл позже, подключаем счётчик.
    window.addEventListener('obraz:data-changed', () => {
        const code = getCode();
        if (code && !document.querySelector('script[data-goatcounter]')) injectCounter(code);
    });
})();
