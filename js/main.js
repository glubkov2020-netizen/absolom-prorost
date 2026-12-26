(function () {
    const burger = document.getElementById('burger');
    const nav = document.getElementById('nav');
    const header = document.getElementById('header');

    if (burger && nav) {
        const toggle = (force) => {
            const isOpen = typeof force === 'boolean' ? force : !nav.classList.contains('is-open');
            nav.classList.toggle('is-open', isOpen);
            burger.classList.toggle('is-active', isOpen);
            burger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
            document.body.style.overflow = isOpen ? 'hidden' : '';
        };

        burger.addEventListener('click', () => toggle());
        nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => toggle(false)));

        document.addEventListener('click', (e) => {
            if (!nav.classList.contains('is-open')) return;
            if (nav.contains(e.target) || burger.contains(e.target)) return;
            toggle(false);
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && nav.classList.contains('is-open')) toggle(false);
        });
    }

    if (header) {
        let ticking = false;
        const onScroll = () => {
            if (ticking) return;
            ticking = true;
            requestAnimationFrame(() => {
                header.classList.toggle('is-scrolled', window.scrollY > 8);
                ticking = false;
            });
        };
        window.addEventListener('scroll', onScroll, { passive: true });
        onScroll();
    }

    // Тактильная отдача на кнопках (mobile)
    if (matchMedia('(pointer: coarse)').matches && navigator.vibrate) {
        document.addEventListener('click', (e) => {
            const btn = e.target.closest('.btn, .mobile-bar__btn, .theme-switch');
            if (btn) navigator.vibrate(8);
        }, { passive: true });
    }
})();
// ===== Прогресс чтения и кнопка «Наверх» =====
(function () {
    const doc = document.documentElement;

    const bar = document.createElement('div');
    bar.className = 'scroll-progress';
    bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);

    const btn = document.createElement('button');
    btn.className = 'to-top';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Наверх');
    btn.title = 'Наверх';
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="M5 12l7-7 7 7"/></svg>';
    document.body.appendChild(btn);

    let ticking = false;
    const update = () => {
        ticking = false;
        const max = doc.scrollHeight - window.innerHeight;
        const y = window.scrollY || doc.scrollTop || 0;
        bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, y / max).toFixed(4) : 0) + ')';
        btn.classList.toggle('is-visible', y > 700);
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    window.addEventListener('obraz:data-changed', onScroll);
    update();

    btn.addEventListener('click', () => {
        const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    });
})();

// ===== Горизонтальная прокрутка лент колёсиком мыши =====
(function () {
    const SCROLLER = '.chat-panel__suggest, .m-carousel, .hero__badges, [data-wheel-x]';

    const isScrollableX = (el) => el && el.scrollWidth - el.clientWidth > 4;

    document.addEventListener('wheel', (e) => {
        if (e.ctrlKey || e.defaultPrevented) return;
        const t = e.target instanceof Element ? e.target : null;
        if (!t) return;
        const el = t.closest(SCROLLER);
        if (!el || !isScrollableX(el)) return;
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (!delta) return;
        const max = el.scrollWidth - el.clientWidth;
        const goRight = delta > 0;
        if ((goRight && el.scrollLeft >= max - 1) || (!goRight && el.scrollLeft <= 1)) return;
        e.preventDefault();
        const unit = e.deltaMode === 1 ? 32 : 1;
        el.scrollLeft = Math.max(0, Math.min(max, el.scrollLeft + delta * unit));
        mark(el);
    }, { passive: false });

    const mark = (el) => {
        if (!el || !el.classList) return;
        const max = el.scrollWidth - el.clientWidth;
        el.classList.toggle('is-scrollable', max > 4);
        el.classList.toggle('is-at-end', max > 4 && el.scrollLeft >= max - 2);
    };
    const markAll = () => document.querySelectorAll('.chat-panel__suggest').forEach(mark);
    window.ObrazMarkScrollX = markAll;

    document.addEventListener('scroll', (e) => {
        const el = e.target;
        if (el instanceof Element && el.matches && el.matches(SCROLLER)) mark(el);
    }, true);
    window.addEventListener('resize', markAll, { passive: true });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', markAll);
    else markAll();
    setTimeout(markAll, 1500);
})();

// ===== PWA: сервис-воркер (офлайн-режим) и кнопка «Установить приложение» =====
(function () {
    const inPreview = window.self !== window.top || new URLSearchParams(location.search).has('preview');
    const isSecure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';

    if (!inPreview && isSecure && 'serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('sw.js').catch(() => {});
        });
    }

    let deferredPrompt = null;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pwa-install';
    btn.setAttribute('aria-label', 'Установить приложение на устройство');
    btn.title = 'Установить приложение';
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 19h16"/></svg><span>Установить</span>';
    btn.hidden = true;

    const showInstall = (show) => {
        if (inPreview) return;
        btn.hidden = !show;
    };

    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;
        try { if (localStorage.getItem('obraz_pwa_installed') === '1') return; } catch (err) {}
        showInstall(true);
    });

    btn.addEventListener('click', async () => {
        if (!deferredPrompt) return;
        try {
            deferredPrompt.prompt();
            const res = await deferredPrompt.userChoice;
            if (res && res.outcome === 'accepted') {
                try { localStorage.setItem('obraz_pwa_installed', '1'); } catch (err) {}
                showInstall(false);
            }
        } catch (err) {}
        deferredPrompt = null;
    });

    window.addEventListener('appinstalled', () => {
        try { localStorage.setItem('obraz_pwa_installed', '1'); } catch (err) {}
        showInstall(false);
    });

    const appendBtn = () => { if (!document.querySelector('.pwa-install')) document.body.appendChild(btn); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', appendBtn);
    else appendBtn();
})();
