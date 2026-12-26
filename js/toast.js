(function () {
    const ensureContainer = () => {
        let c = document.getElementById('toastContainer');
        if (c) return c;
        c = document.createElement('div');
        c.id = 'toastContainer';
        c.className = 'toast-container';
        c.setAttribute('role', 'status');
        c.setAttribute('aria-live', 'polite');
        c.setAttribute('aria-atomic', 'false');
        document.body.appendChild(c);
        return c;
    };

    const show = (msg, opts = {}) => {
        const c = ensureContainer();
        const el = document.createElement('div');
        el.className = 'toast toast--' + (opts.type || 'info');
        el.textContent = msg;
        c.appendChild(el);
        requestAnimationFrame(() => el.classList.add('is-visible'));
        setTimeout(() => {
            el.classList.remove('is-visible');
            setTimeout(() => el.remove(), 300);
        }, opts.duration || 2600);
    };

    // Патчим save: единый тост здесь
    const patchSave = () => {
        if (!window.ObrazStore || window.ObrazStore.__toastPatched) return;
        const orig = window.ObrazStore.save;
        window.ObrazStore.save = function (data) {
            const ok = orig.call(window.ObrazStore, data);
            if (ok) show('Изменения сохранены');
            return ok;
        };
        window.ObrazStore.__toastPatched = true;
    };

    window.ObrazToast = { show };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', patchSave);
    else patchSave();
})();