(function () {
    const selector = '.reveal';
    const elements = () => Array.from(document.querySelectorAll(selector));

    const show = (el) => {
        if (!el) return;
        el.classList.add('is-visible');
    };

    const init = () => {
        const els = elements();
        if (!els.length) return;

        // Если IntersectionObserver не поддерживается — показываем всё
        if (!('IntersectionObserver' in window)) {
            els.forEach(show);
            return;
        }

        const io = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    show(entry.target);
                    io.unobserve(entry.target);
                }
            });
        }, { threshold: 0.05, rootMargin: '0px 0px -40px 0px' });

        els.forEach(el => {
            if (!el.classList.contains('is-visible')) io.observe(el);
        });

        // Fallback: через 1.2 сек показываем ВСЁ (на случай, если IO не сработал)
        setTimeout(() => els.forEach(show), 1200);
    };

    document.addEventListener('DOMContentLoaded', init);
    window.addEventListener('obraz:data-changed', () => setTimeout(init, 100));

    // На мобилке/при reduced-motion просто всё показываем
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        document.addEventListener('DOMContentLoaded', () => elements().forEach(show));
    }
})();