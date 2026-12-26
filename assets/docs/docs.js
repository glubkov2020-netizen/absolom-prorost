(function () {
    const links = Array.from(document.querySelectorAll('.doc-toc a'));
    if (!links.length) return;
    const map = new Map();
    links.forEach(a => {
        const id = (a.getAttribute('href') || '').replace('#', '');
        const sec = id ? document.getElementById(id) : null;
        if (sec) map.set(sec, a);
    });
    if (!map.size) return;

    const setActive = (link) => {
        links.forEach(a => a.classList.toggle('is-active', a === link));
    };

    if ('IntersectionObserver' in window) {
        let visible = new Map();
        const obs = new IntersectionObserver((entries) => {
            entries.forEach(en => {
                if (en.isIntersecting) visible.set(en.target, en.boundingClientRect.top);
                else visible.delete(en.target);
            });
            if (!visible.size) return;
            let best = null;
            let bestTop = Infinity;
            visible.forEach((top, sec) => {
                if (top < bestTop) { bestTop = top; best = sec; }
            });
            if (best && map.has(best)) setActive(map.get(best));
        }, { rootMargin: '-90px 0px -65% 0px', threshold: 0 });
        map.forEach((_, sec) => obs.observe(sec));
    }
})();

(function () {
    // Подставляем реальные контакты из data.json в текст документа
    const apply = (site) => {
        if (!site) return;
        const email = String(site.email || '').trim();
        const whatsapp = String(site.whatsapp || '').trim();
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const nodes = [];
        while (walker.nextNode()) nodes.push(walker.currentNode);
        nodes.forEach((node) => {
            if (email && !/@example\./i.test(email)) node.nodeValue = node.nodeValue.replace(/hello@example\.com/gi, email);
        });
        document.querySelectorAll('a[href]').forEach((a) => {
            const href = a.getAttribute('href') || '';
            if (email && !/@example\./i.test(email) && /^mailto:hello@example\.com/i.test(href)) a.setAttribute('href', 'mailto:' + email);
            if (whatsapp && /wa\.me\/79000000000/i.test(href)) a.setAttribute('href', whatsapp);
        });
    };
    fetch('../../data.json?t=' + Date.now(), { cache: 'no-store' })
        .then((r) => r.ok ? r.json() : null)
        .then((d) => { if (d && d.site) apply(d.site); })
        .catch(() => {});
})();

(function () {
    // Переключатель темы: общий ключ с основным сайтом (obraz_theme)
    const KEY = 'obraz_theme';
    const root = document.documentElement;
    const btn = document.getElementById('docThemeSwitch');

    const resolve = () => {
        try {
            const stored = localStorage.getItem(KEY);
            if (stored === 'dark' || stored === 'light') return stored;
        } catch (e) {}
        try { return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; } catch (e) { return 'light'; }
    };

    const apply = (theme) => {
        root.setAttribute('data-theme', theme);
        if (!btn) return;
        const icon = btn.querySelector('[aria-hidden="true"]');
        if (icon) icon.textContent = theme === 'dark' ? '☀' : '☾';
        btn.setAttribute('aria-label', theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему');
        btn.setAttribute('title', theme === 'dark' ? 'Светлая тема' : 'Тёмная тема');
        btn.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
    };

    apply(resolve());

    if (btn) {
        btn.addEventListener('click', () => {
            const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
            try { localStorage.setItem(KEY, next); } catch (e) {}
            apply(next);
        });
    }

    // Если тему переключили на сайте в другой вкладке — подхватываем
    window.addEventListener('storage', (e) => {
        if (e.key === KEY) apply(resolve());
    });
})();
