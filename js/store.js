(function () {
    const KEY = 'obraz_data_v2';
    const EVT = 'obraz:data-changed';

    const deepMerge = (base, patch) => {
        if (Array.isArray(patch)) return patch;
        if (patch && typeof patch === 'object' && base && typeof base === 'object') {
            const out = Object.assign({}, base);
            Object.keys(patch).forEach(k => { out[k] = deepMerge(base[k], patch[k]); });
            return out;
        }
        return patch === undefined ? base : patch;
    };

    const load = () => {
        try {
            const raw = localStorage.getItem(KEY);
            const defaults = JSON.parse(JSON.stringify(window.OBRAZ_DEFAULTS || {}));
            if (!raw) return defaults;
            const parsed = JSON.parse(raw);
            return deepMerge(defaults, parsed);
        } catch (e) {
            console.warn('[ObrazStore] load failed, using defaults', e);
            return JSON.parse(JSON.stringify(window.OBRAZ_DEFAULTS || {}));
        }
    };

    const save = (data) => {
        try {
            localStorage.setItem(KEY, JSON.stringify(data));
            window.dispatchEvent(new CustomEvent(EVT, { detail: data }));
            return true;
        } catch (e) {
            console.error('[ObrazStore] save failed', e);
            return false;
        }
    };

    const reset = () => {
        try {
            localStorage.removeItem(KEY);
            const def = JSON.parse(JSON.stringify(window.OBRAZ_DEFAULTS || {}));
            window.dispatchEvent(new CustomEvent(EVT, { detail: def }));
            return true;
        } catch (e) { return false; }
    };

    window.ObrazStore = { load, save, reset, KEY, EVT };
})();