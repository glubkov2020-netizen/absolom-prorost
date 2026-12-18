(function () {
    const KEY = 'obraz_theme';

    const getStored = () => {
        try { return localStorage.getItem(KEY); } catch (e) { return null; }
    };

    const prefersDark = () => {
        try { return matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) { return false; }
    };

    const resolve = () => {
        const stored = getStored();
        if (stored === 'dark' || stored === 'light') return stored;
        return prefersDark() ? 'dark' : 'light';
    };

    const apply = (theme) => {
        document.documentElement.setAttribute('data-theme', theme);
        const btn = document.getElementById('themeSwitch');
        if (btn) {
            const icon = btn.querySelector('.theme-switch__icon');
            if (icon) icon.textContent = theme === 'dark' ? '☀' : '☾';
            btn.setAttribute('aria-label', theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему');
            btn.setAttribute('title', theme === 'dark' ? 'Светлая тема' : 'Тёмная тема');
            btn.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
        }
    };

    const set = (theme) => {
        try { localStorage.setItem(KEY, theme); } catch (e) {}
        apply(theme);
    };

    // КРИТИЧНО: применяем тему до загрузки стилей
    apply(resolve());

    const mount = () => {
        if (document.getElementById('themeSwitch')) return;
        const btn = document.createElement('button');
        btn.id = 'themeSwitch';
        btn.className = 'theme-switch';
        btn.setAttribute('type', 'button');
        btn.innerHTML = '<span class="theme-switch__icon">☾</span>';
        apply(resolve());
        btn.addEventListener('click', () => {
            const cur = document.documentElement.getAttribute('data-theme');
            const next = cur === 'dark' ? 'light' : 'dark';
            set(next);
            if (navigator.vibrate && matchMedia('(pointer: coarse)').matches) navigator.vibrate(8);
        });
        document.body.appendChild(btn);
    };

    // Следим за системной темой
    try {
        const mq = matchMedia('(prefers-color-scheme: dark)');
        mq.addEventListener('change', () => {
            if (!getStored()) apply(resolve());
        });
    } catch (e) {}

    document.addEventListener('DOMContentLoaded', mount);
})();