(function () {
    const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    const trap = (container, e) => {
        if (!container) return;
        const nodes = Array.from(container.querySelectorAll(FOCUSABLE)).filter(n => n.offsetParent !== null || n === document.activeElement);
        if (!nodes.length) return;
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
            e.preventDefault(); last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault(); first.focus();
        }
    };

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Tab') return;
        const open = document.querySelector('.modal.is-open, .admin-split-modal.is-open');
        if (!open) return;
        const panel = open.querySelector('.modal__panel, .admin-split, .admin-editor');
        trap(panel, e);
    });

    // Запоминаем и восстанавливаем фокус при открытии/закрытии модалок
    const watched = ['loginModal', 'adminModal', 'searchModal', 'journalModal', 'pdfModal'];
    let lastFocus = null;
    const observer = new MutationObserver(() => {
        watched.forEach(id => {
            const el = document.getElementById(id);
            if (!el) return;
            if (el.classList.contains('is-open')) {
                if (!el.dataset.prevFocus) {
                    lastFocus = document.activeElement;
                    el.dataset.prevFocus = '1';
                    setTimeout(() => {
                        const first = el.querySelector(FOCUSABLE);
                        if (first && !el.querySelector(':focus')) first.focus();
                    }, 50);
                }
            } else if (el.dataset.prevFocus) {
                delete el.dataset.prevFocus;
                if (lastFocus && lastFocus.focus) {
                    try { lastFocus.focus(); } catch (_) {}
                }
            }
        });
    });
    // Модалки админки и поиска создаются лениво, поэтому следим и за новыми узлами
    const observed = new WeakSet();
    const watch = (id) => {
        const el = document.getElementById(id);
        if (el && !observed.has(el)) {
            observed.add(el);
            observer.observe(el, { attributes: true, attributeFilter: ['class'] });
        }
    };
    const watchAll = () => watched.forEach(watch);
    const start = () => {
        watchAll();
        const mo = new MutationObserver(watchAll);
        mo.observe(document.body, { childList: true });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();