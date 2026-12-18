(function () {
    if (!('ontouchstart' in window)) return;

    const THRESHOLD = 60;

    const attachSwipeClose = (el, onClose, opts = {}) => {
        if (!el || el.dataset.swipeBound) return;
        el.dataset.swipeBound = '1';
        let startX = 0, startY = 0, started = false;
        el.addEventListener('touchstart', (e) => {
            if (e.touches.length !== 1) return;
            startX = e.touches[0].clientX;
            startY = e.touches[0].clientY;
            started = true;
        }, { passive: true });
        el.addEventListener('touchend', (e) => {
            if (!started) return;
            started = false;
            const dx = e.changedTouches[0].clientX - startX;
            const dy = e.changedTouches[0].clientY - startY;
            if (opts.direction === 'left' && dx < -THRESHOLD && Math.abs(dy) < THRESHOLD * 0.7) onClose();
            else if (opts.direction === 'down' && dy > THRESHOLD && Math.abs(dx) < THRESHOLD * 0.7) onClose();
            else if (opts.direction === 'up' && dy < -THRESHOLD && Math.abs(dx) < THRESHOLD * 0.7) onClose();
        }, { passive: true });
    };

    document.addEventListener('DOMContentLoaded', () => {
        // Бургер-меню — свайп влево
        const nav = document.getElementById('nav');
        const burger = document.getElementById('burger');
        if (nav && burger) {
            attachSwipeClose(nav, () => {
                nav.classList.remove('is-open');
                burger.classList.remove('is-active');
            }, { direction: 'left' });
        }

        // Чат — свайп вниз по шапке
        const chatHead = document.querySelector('.chat-panel__head');
        const chatPanel = document.getElementById('chatPanel');
        if (chatHead && chatPanel) {
            attachSwipeClose(chatHead, () => {
                if (chatPanel.classList.contains('is-expanded')) {
                    const expand = document.getElementById('chatExpand');
                    if (expand) expand.click();
                } else {
                    const close = document.getElementById('chatClose');
                    if (close) close.click();
                }
            }, { direction: 'down' });
        }

        // Модалки — свайп вниз по .modal__panel
        document.querySelectorAll('.modal__panel').forEach(panel => {
            attachSwipeClose(panel, () => {
                const m = panel.closest('.modal');
                if (m && m.id) {
                    m.classList.remove('is-open');
                    m.setAttribute('aria-hidden', 'true');
                    if (m.id === 'pdfModal') {
                        const f = document.getElementById('pdfFrame');
                        if (f) f.src = '';
                    }
                    document.body.style.overflow = '';
                }
            }, { direction: 'down' });
        });
    });
})();