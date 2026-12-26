(function () {
    // =========================================================
    // Хранилище контента сайта.
    // Источник правды — файл data.json в репозитории (его публикует админка).
    // localStorage используется только как кэш для мгновенной отрисовки.
    // Личные правки из localStorage (старый ключ obraz_data_v2) на публичный
    // сайт больше не влияют — иначе у каждого посетителя была бы своя версия сайта.
    // =========================================================
    const CACHE_KEY = 'obraz_published_cache_v2';
    const LEGACY_KEY = 'obraz_data_v2';
    const EVT = 'obraz:data-changed';

    const clone = (v) => JSON.parse(JSON.stringify(v));

    const deepMerge = (base, patch) => {
        if (Array.isArray(patch)) return patch;
        if (patch && typeof patch === 'object' && base && typeof base === 'object') {
            const out = Object.assign({}, base);
            Object.keys(patch).forEach(k => { out[k] = deepMerge(base[k], patch[k]); });
            return out;
        }
        return patch === undefined ? base : patch;
    };

    const defaults = () => clone(window.OBRAZ_DEFAULTS || {});

    const stripMeta = (d) => {
        if (!d || typeof d !== 'object' || Array.isArray(d)) return d;
        const out = Object.assign({}, d);
        delete out._meta;
        delete out._note;
        return out;
    };

    const params = new URLSearchParams(location.search);
    let previewMode = params.has('preview');
    let current = defaults();
    let meta = null;
    let source = 'defaults';
    let fetchPromise = null;
    let lastFetchAt = 0;
    let lastResult = null;

    const readCache = () => {
        try {
            const raw = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
            return raw && raw.data ? raw : null;
        } catch (e) { return null; }
    };

    const writeCache = (data, m) => {
        try {
            localStorage.setItem(CACHE_KEY, JSON.stringify({ data, meta: m || null, savedAt: Date.now() }));
        } catch (e) {}
    };

    // Быстрый старт: подхватываем последний известный опубликованный снимок
    if (!previewMode) {
        const cached = readCache();
        if (cached) {
            current = deepMerge(defaults(), stripMeta(cached.data));
            meta = cached.meta || null;
            source = 'cache';
        }
    }

    const emit = (detail) => {
        try { window.dispatchEvent(new CustomEvent(EVT, { detail })); } catch (e) {}
    };

    const applyData = (data, newMeta, opts) => {
        const options = opts || {};
        current = deepMerge(defaults(), stripMeta(data));
        meta = newMeta !== undefined ? newMeta : ((data && data._meta) || null);
        source = options.source || 'network';
        if (!options.skipCache) writeCache(current, meta);
        emit(current);
    };

    const fetchPublished = (opts) => {
        if (previewMode) return Promise.resolve({ data: current, meta, changed: false });
        if (fetchPromise && !(opts && opts.force)) return fetchPromise;
        fetchPromise = fetch('data.json?t=' + Date.now(), { cache: 'no-store', credentials: 'same-origin' })
            .then((res) => {
                if (!res.ok) throw new Error('HTTP ' + res.status);
                return res.json();
            })
            .then((data) => {
                if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Некорректный data.json');
                if (previewMode) return { data: current, meta, changed: false };
                const next = deepMerge(defaults(), stripMeta(data));
                const nextMeta = data._meta || null;
                const changed = JSON.stringify(current) !== JSON.stringify(next) ||
                    JSON.stringify(meta) !== JSON.stringify(nextMeta);
                if (changed) applyData(data, nextMeta, { source: 'network' });
                else {
                    meta = nextMeta;
                    writeCache(current, meta);
                }
                lastFetchAt = Date.now();
                lastResult = { data: current, meta, changed };
                return { data: current, meta, changed };
            })
            .catch((err) => {
                console.warn('[ObrazStore] data.json не загружен, используется кэш/значения по умолчанию', err);
                return { data: current, meta, changed: false, error: err };
            })
            .finally(() => { fetchPromise = null; });
        return fetchPromise;
    };

    const persist = (data) => {
        try {
            applyData(data, data && data._meta, { source: 'admin' });
            return true;
        } catch (e) {
            console.error('[ObrazStore] save failed', e);
            return false;
        }
    };

    // save оставлен для совместимости (его оборачивает toast.js)
    const save = (data) => persist(data);
    // setPublished не оборачивается тостом — используется после публикации в админке
    const setPublished = (data) => persist(data);

    const reset = () => {
        try { localStorage.removeItem(CACHE_KEY); } catch (e) {}
        current = defaults();
        meta = null;
        source = 'defaults';
        emit(current);
        return true;
    };

    // Живое превью: страница в iframe получает данные из админки через postMessage
    window.addEventListener('message', (e) => {
        if (e.origin !== location.origin) return;
        const msg = e.data;
        if (!msg || msg.type !== 'obraz:preview-data' || !msg.data) return;
        previewMode = true;
        applyData(msg.data, null, { skipCache: true, source: 'preview' });
    });

    // Синхронизация между вкладками одного браузера (когда админ опубликовал)
    window.addEventListener('storage', (e) => {
        if (e.key !== CACHE_KEY || !e.newValue || previewMode) return;
        try {
            const parsed = JSON.parse(e.newValue);
            if (parsed && parsed.data) {
                current = deepMerge(defaults(), stripMeta(parsed.data));
                meta = parsed.meta || null;
                source = 'cache';
                emit(current);
            }
        } catch (err) {}
    });

    window.ObrazStore = {
        load: () => current,
        save,
        setPublished,
        reset,
        refresh: () => fetchPublished({ force: true }),
        ready: () => {
            if (fetchPromise) return fetchPromise;
            if (lastResult && Date.now() - lastFetchAt < 15000) return Promise.resolve(lastResult);
            return fetchPublished();
        },
        getMeta: () => meta,
        isPreview: () => previewMode,
        stripMeta,
        CACHE_KEY,
        LEGACY_KEY,
        EVT
    };

    // Сразу после загрузки скрипта тянем свежий data.json
    fetchPublished();
})();
