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
