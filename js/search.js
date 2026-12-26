(function () {
    const $ = (s, r = document) => r.querySelector(s);
    const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const escHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const MODAL_ID = 'searchModal';
    const PAGE_MAP = {
        index: 'Главная',
        about: 'О себе',
        parents: 'Родителям',
        teens: 'Подросткам',
        journal: 'Журнал',
        reviews: 'Отзывы',
        documents: 'Документы'
    };

    let modal, input, results, chipsRow, suggestRow;
    let cachedIndex = null;
    let cachedSnap = '';
    let activeFilter = 'all';
    let currentResults = [];
    let activeIdx = -1;

    // =========================================
    // ИНДЕКС
    // =========================================
    const hash = (d) => {
        if (window.ObrazRender && window.ObrazRender.cheapHash) return window.ObrazRender.cheapHash(d);
        try { return JSON.stringify(d).length + ''; } catch (e) { return String(Math.random()); }
    };

    const addItem = (list, opts) => {
        list.push({
            kind: opts.kind || 'text',
            page: opts.page,
            pageLabel: opts.pageLabel || PAGE_MAP[opts.page] || opts.page,
            title: opts.title || '',
            text: opts.text || '',
            url: opts.url,
            anchor: opts.anchor || '',
            section: opts.section || '',
            selector: opts.selector || '',  // для подсветки на целевой странице
            keywords: opts.keywords || ''
        });
    };

    const buildIndex = (d) => {
        const out = [];
        const push = (opts) => addItem(out, opts);

        // Hero
        push({ kind: 'hero', page: 'index', title: d.hero?.title?.replace(/<[^>]+>/g, ' ') || '', text: d.hero?.text || '', url: 'index.html#hero', anchor: 'hero', section: '#hero', selector: '#hero' });
        (d.hero?.badges || []).forEach((b, i) => push({ kind: 'hero', page: 'index', title: b, text: 'Преимущество', url: 'index.html#hero', anchor: 'hero', section: '#hero', selector: '#hero .hero__badges' }));

        // About
        push({ kind: 'about', page: 'index', title: d.about?.title || '', text: (d.about?.paragraphs || []).join(' '), url: 'index.html#about', anchor: 'about', section: '#about', selector: '#about' });

        // Directions
        (d.directions?.items || []).forEach((it, i) => {
            push({
                kind: 'direction', page: 'index',
                title: it.title, text: (it.text || '') + ' ' + (it.result || ''),
                url: 'index.html#directions',
                anchor: 'directions', section: '#directions',
                selector: `#directions .card:nth-child(${i + 1})`
            });
        });

        // Services
        (d.services?.items || []).forEach((it, i) => {
            push({
                kind: 'service', page: 'index',
                title: it.title, text: (it.tag || '') + ' ' + (it.text || ''),
                url: 'index.html#services',
                anchor: 'services', section: '#services',
                selector: `#services .service:nth-child(${i + 1})`
            });
        });

        // Process
        (d.process?.steps || []).forEach((s, i) => {
            push({
                kind: 'step', page: 'index',
                title: s.title, text: s.text,
                url: 'index.html#process',
                anchor: 'process', section: '#process',
                selector: `#process .step:nth-child(${i + 1})`
            });
        });

        // Result
        push({ kind: 'result', page: 'index', title: d.result?.title || '', text: d.result?.text || '', url: 'index.html', anchor: '', section: '.result', selector: '.result__inner' });

        // Audience
        (d.audience?.items || []).forEach((it, i) => {
            push({
                kind: 'audience', page: 'index',
                title: it.title, text: it.text,
                url: 'index.html',
                section: '[data-audience]',
                selector: `[data-audience] .card:nth-child(${i + 1})`
            });
        });

        // Guarantees
        (d.guarantees?.items || []).forEach((it, i) => {
            push({
                kind: 'guarantee', page: 'index',
                title: it.title, text: it.text,
                url: 'index.html',
                section: '[data-guarantees]',
                selector: `[data-guarantees] .card:nth-child(${i + 1})`
            });
        });

        // FAQ
        (d.faq?.items || []).forEach((f, i) => {
            push({
                kind: 'faq', page: 'index',
                title: f.q, text: f.a,
                url: 'index.html#faq',
                anchor: 'faq', section: '#faq',
                selector: `#faq .faq__item:nth-child(${i + 1})`
            });
        });

        // Contact
        push({ kind: 'contact', page: 'index', title: d.contact?.title || '', text: d.contact?.text || '', url: 'index.html#contact', anchor: 'contact', section: '#contact', selector: '#contact' });
        if (d.site?.email) push({ kind: 'contact', page: 'index', title: 'E-mail', text: d.site.email, url: 'index.html#contact', anchor: 'contact', section: '#contact', selector: '#contact' });

        // About page
        if (d.aboutPage) {
            push({ kind: 'about-page', page: 'about', title: d.aboutPage.title, text: d.aboutPage.text, url: 'about.html', section: '.page-hero', selector: '.page-hero' });
            push({ kind: 'about-page', page: 'about', title: d.aboutPage.bioHeading || 'Био', text: d.aboutPage.bioText || '', url: 'about.html', section: '.profile__bio', selector: '.profile__bio' });
            push({ kind: 'about-page', page: 'about', title: d.aboutPage.approachHeading || 'Подход', text: d.aboutPage.approachText || '', url: 'about.html', section: '.profile__bio', selector: '.profile__bio' });
            (d.aboutPage.list || []).forEach((x, i) => push({
                kind: 'about-page', page: 'about', title: 'Факт', text: x, url: 'about.html',
                section: '.profile__list',
                selector: `.profile__list li:nth-child(${i + 1})`
            }));
            (d.aboutPage.values || []).forEach((v, i) => push({
                kind: 'value', page: 'about', title: v.title, text: v.text, url: 'about.html#values',
                anchor: 'values', section: '[data-values]',
                selector: `[data-values] .card:nth-child(${i + 1})`
            }));
        }

        // Родителям / Подросткам
        [['parentsPage', 'parents', 'parents.html'], ['teensPage', 'teens', 'teens.html']].forEach(([key, pg, file]) => {
            const p = d[key];
            if (!p) return;
            push({ kind: 'subpage', page: pg, title: p.title || '', text: p.text || '', url: file, section: '.page-hero', selector: '.page-hero' });
            (p.cards || []).forEach((c, i) => push({
                kind: 'subpage', page: pg, title: c.title, text: c.text, url: file,
                section: '.cards',
                selector: `.cards .card:nth-child(${i + 1})`
            }));
            (p.list || []).forEach((x, i) => push({
                kind: 'subpage', page: pg, title: (i + 1) + '. ' + (p.listTitle || 'Памятка'), text: x, url: file,
                section: '.profile__list',
                selector: `.profile__list li:nth-child(${i + 1})`
            }));
        });

        // Journal
        (d.journalPage?.items || []).forEach((it, i) => {
            push({
                kind: 'journal', page: 'journal',
                title: it.title,
                text: (it.excerpt || '') + ' ' + (it.body || ''),
                url: 'journal.html',
                section: '.journal__grid',
                selector: `.journal-card:nth-child(${i + 1})`
            });
        });

        // Reviews
        (d.reviewsPage?.items || []).filter(it => !it.status || it.status === 'published').forEach((it, i) => {
            push({
                kind: 'review', page: 'reviews',
                title: it.name + (it.role ? ' — ' + it.role : ''),
                text: it.text,
                url: 'reviews.html',
                section: '.reviews__grid',
                selector: `.review-card:nth-child(${i + 1})`
            });
        });

        // Documents
        const DOC_KEYWORDS = {
            'privacy.html': 'конфиденциальность конфиденциальности приватность защита данных персональные данные 152-фз',
            'consent.html': 'согласие на обработку данных пдн персональные данные',
            'consent-review.html': 'отзыв согласие на публикацию отзыва',
            'terms.html': 'соглашение правила сайта условия использования',
            'offer.html': 'оферта договор оплата возврат перенос консультационные услуги',
            'cookie.html': 'cookie куки локальное хранилище cookies',
            'requisites.html': 'реквизиты исполнитель инн огрн оплата'
        };
        (d.documentsPage?.docs || []).forEach((it, i) => {
            const fileName = String(it.file || '').split('/').pop();
            push({
                kind: 'document', page: 'documents',
                title: it.title, text: it.subtitle || '',
                keywords: DOC_KEYWORDS[fileName] || '',
                url: 'documents.html',
                section: '.docs__list',
                selector: `.doc-item:nth-child(${i + 1})`
            });
        });
        (d.documentsPage?.requisites || []).forEach((r, i) => {
            push({
                kind: 'requisite', page: 'documents',
                title: r.title, text: r.text,
                url: 'documents.html',
                section: '.docs__requisites',
                selector: `.docs__requisites .doc-item:nth-child(${i + 1})`
            });
        });

        // Нормализуем
        return out.map(it => ({
            ...it,
            title: it.title.trim(),
            text: (it.text || '').trim(),
            hay: ((it.title + ' ' + it.text + ' ' + it.keywords).toLowerCase().replace(/ё/g, 'е'))
        })).filter(it => it.title || it.text);
    };

    const getIndex = () => {
        if (!window.ObrazStore) return [];
        const d = window.ObrazStore.load();
        const snap = hash(d);
        if (snap !== cachedSnap) {
            cachedIndex = buildIndex(d);
            cachedSnap = snap;
        }
        return cachedIndex;
    };

    // =========================================
    // ПОИСК
    // =========================================
    const highlight = (text, q) => {
        if (!q) return escHtml(text);
        const safe = escRe(q);
        const re = new RegExp('(' + safe + ')', 'gi');
        return escHtml(text).replace(re, '<mark>$1</mark>');
    };

    const search = (q) => {
        const idx = getIndex();
        const raw = q.trim();
        if (!raw) return [];
        const norm = raw.toLowerCase().replace(/ё/g, 'е');
        const words = norm.split(/\s+/).filter(Boolean);

        const scored = [];
        for (const it of idx) {
            if (activeFilter !== 'all' && !it.kind.startsWith(activeFilter)) continue;
            let score = 0;
            const t = it.title.toLowerCase().replace(/ё/g, 'е');
            const h = it.hay || t;
            if (t === norm) score += 100;
            if (t.includes(norm)) score += 40;
            words.forEach(w => {
                if (t.includes(w)) score += 12;
                if (h.includes(w)) score += 4;
            });
            if (score > 0) scored.push({ it, score });
        }
        scored.sort((a, b) => b.score - a.score);
        return scored.slice(0, 40).map(x => x.it);
    };

    // =========================================
    // РЕНДЕР
    // =========================================
    const renderSuggestions = () => {
        const chips = [
            { key: 'all', label: 'Всё' },
            { key: 'direction', label: 'Направления' },
            { key: 'service', label: 'Услуги' },
            { key: 'step', label: 'Процесс' },
            { key: 'faq', label: 'FAQ' },
            { key: 'journal', label: 'Журнал' },
            { key: 'review', label: 'Отзывы' },
            { key: 'document', label: 'Документы' }
        ];
        chipsRow.innerHTML = chips.map(c =>
            `<button type="button" class="search-chip ${activeFilter === c.key ? 'is-active' : ''}" data-filter="${c.key}">${c.label}</button>`
        ).join('');
        chipsRow.querySelectorAll('[data-filter]').forEach(b => {
            b.addEventListener('click', () => {
                activeFilter = b.dataset.filter;
                render(input.value);
                renderSuggestions();
            });
        });
    };

    const renderDefault = () => {
        const samples = ['профориентация', 'вуз', 'карьера', 'подростки', 'стоимость', 'онлайн', 'документы'];
        results.innerHTML = `
            <p class="search-modal__hint" style="padding-bottom:6px;">Начните вводить или выберите тему:</p>
            <div class="search-modal__suggest">
                ${samples.map(s => `<button type="button" class="search-chip" data-suggest="${s}">${s}</button>`).join('')}
            </div>
        `;
        results.querySelectorAll('[data-suggest]').forEach(b => {
            b.addEventListener('click', () => { input.value = b.dataset.suggest; input.focus(); render(b.dataset.suggest); });
        });
    };

    const render = (q) => {
        currentResults = [];
        activeIdx = -1;
        if (!q) { renderDefault(); return; }
        const hits = search(q);
        if (!hits.length) {
            results.innerHTML = `<p class="search-modal__hint">Ничего не найдено. Попробуйте другой запрос.</p>`;
            return;
        }
        results.innerHTML = hits.map((it, i) => `
            <button type="button" class="search-result" data-idx="${i}" data-url="${escHtml(it.url)}" data-selector="${escHtml(it.selector)}" data-anchor="${escHtml(it.anchor)}">
                <div class="search-result__row">
                    <span class="search-result__kind">${escHtml(it.kind)}</span>
                    <span class="search-result__page">${escHtml(it.pageLabel)}</span>
                </div>
                <span class="search-result__title">${highlight(it.title, q)}</span>
                ${it.text ? `<span class="search-result__text">${highlight(it.text, q)}</span>` : ''}
            </button>
        `).join('');
        currentResults = hits;
        results.querySelectorAll('.search-result').forEach(el => {
            el.addEventListener('click', () => {
                const idx = Number(el.dataset.idx);
                activate(currentResults[idx]);
            });
        });
    };

    // =========================================
    // ПЕРЕХОД + ПОДСВЕТКА
    // =========================================
    const activate = (item) => {
        if (!item) return;
        close();

        // Если текущая страница отличается — переходим с хэшем
        const currentPage = (location.pathname.split('/').pop() || 'index.html');
        const targetUrl = item.url;
        const targetPath = targetUrl.split('#')[0] || 'index.html';
        const targetHash = targetUrl.split('#')[1] || '';

        // Запоминаем, куда подсветить — чтобы после перезагрузки/перехода показать
        try {
            sessionStorage.setItem('obraz_search_flash', JSON.stringify({
                url: targetUrl,
                selector: item.selector || '',
                anchor: item.anchor || '',
                ts: Date.now()
            }));
        } catch (e) {}

        if (targetPath === currentPage) {
            // Та же страница — прокручиваем и подсвечиваем сразу
            flashOnPage(item);
        } else {
            // Другая страница — переходим
            location.href = targetUrl;
        }
    };

    const flashOnPage = (item) => {
        const sel = item.selector || item.section || (item.anchor ? '#' + item.anchor : '');
        if (!sel) return;
        const el = document.querySelector(sel);
        if (!el) {
            // Fallback: попробуем по anchor
            if (item.anchor) {
                const a = document.getElementById(item.anchor);
                if (a) { a.scrollIntoView({ behavior: 'smooth', block: 'start' }); flashEl(a); return; }
            }
            return;
        }
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        flashEl(el);
    };

    const flashEl = (el) => {
        el.classList.remove('search-target-flash');
        // Перезапуск анимации
        void el.offsetWidth;
        el.classList.add('search-target-flash');
        setTimeout(() => el.classList.remove('search-target-flash'), 2200);
    };

    // Восстановление после перехода
    const restoreFlash = () => {
        let data;
        try { data = JSON.parse(sessionStorage.getItem('obraz_search_flash') || 'null'); } catch (e) { data = null; }
        if (!data) return;
        if (Date.now() - data.ts > 10000) { sessionStorage.removeItem('obraz_search_flash'); return; }
        const current = location.pathname.split('/').pop() || 'index.html';
        const target = (data.url.split('#')[0] || 'index.html');
        if (target !== current) return;

        sessionStorage.removeItem('obraz_search_flash');

        // Даём DOM дорисоваться
        setTimeout(() => {
            const el = (data.selector && document.querySelector(data.selector))
                || (data.anchor && document.getElementById(data.anchor))
                || null;
            if (!el) return;
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            flashEl(el);
        }, 250);
    };

    // =========================================
    // МОНТАЖ
    // =========================================
    const mount = () => {
        if (document.getElementById(MODAL_ID)) {
            modal = document.getElementById(MODAL_ID);
            input = document.getElementById('searchInput');
            results = document.getElementById('searchResults');
            chipsRow = document.getElementById('searchChips');
            suggestRow = null;
            return;
        }

        const html = `
            <div class="search-modal" id="${MODAL_ID}" aria-hidden="true" role="dialog" aria-modal="true" aria-label="Поиск по сайту">
                <div class="search-modal__panel">
                    <button type="button" class="search-modal__close" data-close="searchModal" aria-label="Закрыть">×</button>
                    <p class="search-modal__eyebrow">Поиск по сайту</p>
                    <h2 class="search-modal__title">Что найти?</h2>
                    <div class="search-modal__field">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>
                        <input type="search" id="searchInput" class="search-modal__input" placeholder="Например: вуз, профориентация, отзывы…" autocomplete="off" aria-label="Поисковый запрос">
                    </div>
                    <div class="search-modal__filters" id="searchChips"></div>
                    <div class="search-modal__results" id="searchResults" role="region" aria-label="Результаты поиска" aria-live="polite"></div>
                    <div class="search-modal__footer">
                        <span><kbd>↑</kbd><kbd>↓</kbd> навигация</span>
                        <span><kbd>Enter</kbd> открыть</span>
                        <span><kbd>Esc</kbd> закрыть</span>
                    </div>
                </div>
            </div>
        `;
        const wrap = document.createElement('div');
        wrap.innerHTML = html;
        document.body.appendChild(wrap);

        modal = document.getElementById(MODAL_ID);
        input = document.getElementById('searchInput');
        results = document.getElementById('searchResults');
        chipsRow = document.getElementById('searchChips');

        input.addEventListener('input', () => render(input.value.trim()));

        document.addEventListener('keydown', (e) => {
            if (!modal.classList.contains('is-open')) return;
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (!currentResults.length) return;
                activeIdx = (activeIdx + 1) % currentResults.length;
                markActive();
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (!currentResults.length) return;
                activeIdx = (activeIdx - 1 + currentResults.length) % currentResults.length;
                markActive();
            } else if (e.key === 'Enter') {
                if (activeIdx >= 0 && currentResults[activeIdx]) {
                    e.preventDefault();
                    activate(currentResults[activeIdx]);
                }
            }
        });

        modal.addEventListener('click', (e) => {
            if (e.target === modal) close();
            if (e.target.closest('[data-close="searchModal"]')) close();
        });

        document.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                open();
            }
            if (e.key === 'Escape' && modal.classList.contains('is-open')) close();
        });

        renderSuggestions();
        renderDefault();
    };

    const markActive = () => {
        const els = results.querySelectorAll('.search-result');
        els.forEach((el, i) => el.classList.toggle('is-active', i === activeIdx));
        if (els[activeIdx]) els[activeIdx].scrollIntoView({ block: 'nearest' });
    };

    const open = () => {
        mount();
        modal.classList.add('is-open');
        modal.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
        setTimeout(() => { input.focus(); input.select(); }, 100);
        render(input.value.trim());
        renderSuggestions();
    };

    const close = () => {
        if (!modal) return;
        modal.classList.remove('is-open');
        modal.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
        input.value = '';
        activeIdx = -1;
    };

    // =========================================
    // ТРИГГЕР В ХЕДЕРЕ
    // =========================================
    const bindTrigger = () => {
        const btn = document.getElementById('searchTrigger');
        if (!btn || btn.dataset.bound) return;
        btn.dataset.bound = '1';
        btn.addEventListener('click', (e) => { e.preventDefault(); open(); });
    };

    const init = () => {
        mount();
        bindTrigger();
        restoreFlash();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();

    window.ObrazSearch = {
        open, close, search,
        flashOnPage, flashEl,
        _getIndex: getIndex
    };
})();