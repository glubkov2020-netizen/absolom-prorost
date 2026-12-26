(function () {
    const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    // Диалоги, за которыми следим: модалки сайта, админка, справка/медиа/публикация и тур
    const WATCHED = ['loginModal', 'adminModal', 'searchModal', 'journalModal', 'pdfModal', 'adminHelpModal', 'adminMediaModal', 'adminPublishModal', 'adminTour'];
    const openStack = []; // порядок открытия: последний — самый верхний

    const panelOf = (el) => {
        if (!el) return null;
        if (el.id === 'adminTour') return el.querySelector('#adminTourTip') || el;
        return el.querySelector('.modal__panel, .admin-split, .admin-editor') || el;
    };

    const focusablesIn = (container) => Array.from(container.querySelectorAll(FOCUSABLE))
        .filter(n => n.offsetParent !== null || n === document.activeElement);

    const trapTab = (container, e) => {
        if (!container) return;
        const nodes = focusablesIn(container);
        if (!nodes.length) { e.preventDefault(); return; }
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        const active = document.activeElement;
        if (!container.contains(active)) {
            e.preventDefault();
            first.focus();
            return;
        }
        if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
    };

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Tab') return;
        let top = openStack.length ? openStack[openStack.length - 1] : null;
        if (!top || !top.classList.contains('is-open')) {
            // запасной вариант для модалок, открытых без наблюдателя
            top = document.querySelector('.modal.is-open') || document.querySelector('.admin-split-modal.is-open') || null;
        }
        if (!top) return;
        trapTab(panelOf(top), e);
    });

    const isOpen = (el) => el.classList && el.classList.contains('is-open');
    const entered = new WeakSet();

    const onOpen = (el) => {
        if (entered.has(el)) return;
        entered.add(el);
        el.__prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        if (!openStack.includes(el)) openStack.push(el);
        setTimeout(() => {
            if (!isOpen(el)) return;
            const panel = panelOf(el);
            const active = document.activeElement;
            if (panel && panel.contains(active) && active !== document.body) return;
            if (el.id === 'adminTour') {
                const tip = panelOf(el);
                if (tip && !tip.hasAttribute('tabindex')) tip.setAttribute('tabindex', '-1');
                if (tip) tip.focus({ preventScroll: true });
                return;
            }
            const nodes = focusablesIn(panel);
            const preferred = panel && (panel.querySelector('[autofocus]') || nodes.find(n => !n.classList.contains('modal__close')) || nodes[0]);
            if (preferred) { try { preferred.focus({ preventScroll: true }); } catch (_) {} }
        }, 60);
    };

    const onClose = (el) => {
        if (!entered.has(el)) return;
        entered.delete(el);
        const idx = openStack.indexOf(el);
        if (idx !== -1) openStack.splice(idx, 1);
        const prev = el.__prevFocus;
        el.__prevFocus = null;
        if (prev && prev.isConnected && typeof prev.focus === 'function' && !openStack.includes(el)) {
            const top = openStack[openStack.length - 1];
            // не перетягиваем фокус, если поверх открыт другой диалог
            if (!top) {
                const active = document.activeElement;
                if (!active || active === document.body || el.contains(active)) {
                    try { prev.focus({ preventScroll: true }); } catch (_) {}
                }
            }
        }
    };

    const observed = new WeakSet();
    const observer = new MutationObserver((muts) => {
        muts.forEach((m) => {
            const el = m.target;
            if (m.attributeName !== 'class') return;
            if (isOpen(el)) onOpen(el); else onClose(el);
        });
    });

    const watchEl = (el) => {
        if (!el || observed.has(el)) return;
        observed.add(el);
        observer.observe(el, { attributes: true, attributeFilter: ['class'] });
        if (isOpen(el)) onOpen(el);
    };

    const watchAll = () => WATCHED.forEach(id => watchEl(document.getElementById(id)));

    const start = () => {
        watchAll();
        const mo = new MutationObserver(watchAll);
        mo.observe(document.body, { childList: true });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
