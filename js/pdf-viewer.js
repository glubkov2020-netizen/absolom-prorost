(function () {
    // Просмотр правовых документов без iframe:
    // HTML документа загружается через fetch и вставляется в Shadow DOM модального окна
    // вместе со своим docs.css — стили документов не конфликтуют со стилями сайта.
    const MODAL_ID = 'pdfModal';
    const cache = new Map();
    let shadow = null;
    let scroller = null;
    let tocObserver = null;
    let currentDocUrl = '';
    let linksBound = false;
    let openSeq = 0;

    const modalHtml = `
        <div class="modal" id="${MODAL_ID}" aria-hidden="true">
            <div class="modal__panel modal__panel--wide" role="dialog" aria-modal="true" aria-labelledby="pdfTitle">
                <button class="modal__close" data-close="${MODAL_ID}" aria-label="Закрыть">×</button>
                <p class="modal__eyebrow">Документ</p>
                <h2 class="modal__title" id="pdfTitle">Просмотр</h2>
                <div class="doc-viewer" id="pdfViewer" tabindex="0" aria-label="Текст документа"
                     style="margin-top:16px;border-radius:16px;overflow:hidden;border:1px solid var(--color-border);background:var(--color-bg);"></div>
                <div style="margin-top:16px;display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;">
                    <a id="pdfDownload" href="#" target="_blank" rel="noopener" class="btn btn--ghost">Открыть в новой вкладке</a>
                    <button type="button" class="btn btn--primary" data-close="${MODAL_ID}">Закрыть</button>
                </div>
            </div>
        </div>
    `;

    const mount = () => {
        if (document.getElementById(MODAL_ID)) return;
        const wrap = document.createElement('div');
        wrap.innerHTML = modalHtml;
        document.body.appendChild(wrap);
    };

    // Переменные из docs.css: :root внутри Shadow DOM не срабатывает,
    // поэтому объявляем их на :host — дальше они наследуются содержимым.
    const shadowVars = `
        :host {
            --ink: #1B1F3B;
            --ink-soft: #2C3260;
            --text: #2A2F45;
            --muted: #5D6280;
            --bg: #FFFBF7;
            --bg-alt: #F7F3FC;
            --surface: #FFFFFF;
            --border: #E9E4F2;
            --accent: #F28C28;
            --accent-soft: #FFF0DE;
            --violet: #6C57B8;
            --violet-soft: #EFEAFA;
            --blue: #0C71B7;
            --blue-soft: #E8F2FB;
            --purple: #901D78;
            --orange: #ED9146;
            --green: #2E9E6B;
            --green-soft: #E5F5EC;
            --radius: 22px;
            --shadow: 0 24px 60px -34px rgba(27, 31, 59, .4);
            --font: 'Manrope', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
            display: block;
            height: 100%;
        }
        .doc-scroll {
            height: 100%;
            overflow-y: auto;
            overflow-x: hidden;
            -webkit-overflow-scrolling: touch;
            overscroll-behavior: contain;
            scroll-behavior: smooth;
            font-family: var(--font);
            font-size: 16px;
            line-height: 1.7;
            color: var(--text);
            background:
                radial-gradient(1100px 620px at 100% -8%, rgba(242, 140, 40, .13), transparent 60%),
                radial-gradient(900px 560px at -8% 108%, rgba(108, 87, 184, .14), transparent 58%),
                linear-gradient(180deg, #FFFDFA 0%, #FCF8F4 45%, #F7F3FC 100%);
        }
        .doc-state {
            display: flex;
            align-items: center;
            justify-content: center;
            min-height: 100%;
            padding: 32px 24px;
            text-align: center;
            font-family: var(--font);
            font-size: 15px;
            font-weight: 600;
            color: var(--muted);
            background: var(--bg);
        }
        .doc-state--error { color: #B42318; }
        .doc-scroll .doc-topbar, .doc-scroll .doc-main { pointer-events: auto; }
        @media (prefers-reduced-motion: reduce) {
            .doc-scroll { scroll-behavior: auto; }
        }
    `;

    const ensureShadow = () => {
        mount();
        const host = document.getElementById('pdfViewer');
        if (!shadow || shadow.host !== host) {
            shadow = host.attachShadow({ mode: 'open' });
            linksBound = false;
            bindLinks(shadow);
        }
        return shadow;
    };

    const setState = (text, isError) => {
        const sh = ensureShadow();
        sh.innerHTML = `<style>${shadowVars}</style><div class="doc-state${isError ? ' doc-state--error' : ''}">${text}</div>`;
        scroller = null;
    };

    const rewriteUrls = (root, docUrl) => {
        root.querySelectorAll('a[href]').forEach((a) => {
            const href = a.getAttribute('href');
            if (!href || href.startsWith('#') || /^(mailto:|tel:|https?:)/i.test(href)) return;
            try { a.setAttribute('href', new URL(href, docUrl).href); } catch (e) {}
        });
        root.querySelectorAll('img[src]').forEach((img) => {
            const src = img.getAttribute('src');
            if (!src || /^(data:|https?:)/i.test(src)) return;
            try { img.setAttribute('src', new URL(src, docUrl).href); } catch (e) {}
        });
    };

    const applyContacts = (root) => {
        let site = null;
        try { site = window.ObrazStore && window.ObrazStore.load ? window.ObrazStore.load().site : null; } catch (e) {}
        if (!site) return;
        const email = String(site.email || '').trim();
        const whatsapp = String(site.whatsapp || '').trim();
        const replaceText = (node) => {
            if (node.nodeType === 3) {
                let v = node.nodeValue;
                if (email && !/@example\./i.test(email)) v = v.replace(/hello@example\.com/gi, email);
                node.nodeValue = v;
            } else if (node.nodeType === 1) {
                if (node.tagName === 'A') {
                    const href = node.getAttribute('href') || '';
                    if (email && !/@example\./i.test(email) && /^mailto:hello@example\.com/i.test(href)) node.setAttribute('href', 'mailto:' + email);
                    if (whatsapp && /wa\.me\/79000000000/i.test(href)) node.setAttribute('href', whatsapp);
                }
                Array.from(node.childNodes).forEach(replaceText);
            }
        };
        replaceText(root);
    };

    const renderDoc = (html, docUrl) => {
        const parsed = new DOMParser().parseFromString(html, 'text/html');
        parsed.querySelectorAll('script').forEach((s) => s.remove());
        const cssHref = new URL('docs.css?v=3', docUrl).href;

        const body = parsed.body;
        rewriteUrls(body, docUrl);
        applyContacts(body);

        const sh = ensureShadow();
        sh.innerHTML = `<style>${shadowVars}</style>
            <link rel="stylesheet" href="${cssHref}">
            <div class="doc-scroll" id="docScroll" tabindex="-1">${body.innerHTML}</div>`;
        currentDocUrl = docUrl;
        scroller = sh.getElementById('docScroll');
        setupToc(sh);
        bindLinks(sh);
    };

    const setupToc = (sh) => {
        if (tocObserver) { tocObserver.disconnect(); tocObserver = null; }
        const links = Array.from(sh.querySelectorAll('.doc-toc a'));
        if (!links.length || !scroller) return;
        const map = new Map();
        const sections = [];
        links.forEach((a) => {
            const id = (a.getAttribute('href') || '').replace('#', '');
            const sec = id ? sh.querySelector('#' + CSS.escape(id)) : null;
            if (sec) { map.set(sec, a); sections.push(sec); }
        });
        if (!map.size) return;

        const setActive = (link) => links.forEach(a => a.classList.toggle('is-active', a === link));
        const update = () => {
            const box = scroller.getBoundingClientRect();
            const line = 110;
            let best = null;
            for (let i = 0; i < sections.length; i++) {
                const top = sections[i].getBoundingClientRect().top - box.top;
                if (top <= line) best = sections[i];
            }
            if (!best) best = sections[0];
            setActive(map.get(best));
        };

        scroller.addEventListener('scroll', update, { passive: true });
        update();
    };

    const bindLinks = (sh) => {
        if (linksBound) return;
        linksBound = true;
        sh.addEventListener('click', (e) => {
            const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
            if (!a) return;
            const href = a.getAttribute('href') || '';
            if (href.startsWith('#')) {
                e.preventDefault();
                const target = sh.querySelector('#' + CSS.escape(href.slice(1)));
                if (target) target.scrollIntoView({ block: 'start' });
                return;
            }
            let abs;
            try { abs = new URL(href, currentDocUrl || location.href); } catch (err) { return; }
            if (/(^|\/)assets\/docs\/[^/]+\.html$/i.test(abs.pathname)) {
                e.preventDefault();
                const title = (a.textContent || '').trim();
                openPdf(abs.href, title);
                return;
            }
        });
    };

    const fetchDoc = async (url) => {
        if (cache.has(url)) return cache.get(url);
        const res = await fetch(url, { credentials: 'same-origin' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const text = await res.text();
        cache.set(url, text);
        return text;
    };

    const openPdf = async (src, title) => {
        if (!src) return;
        let url;
        try { url = new URL(src, location.href).href; } catch (e) { return; }
        const seq = ++openSeq;

        mount();
        const modal = document.getElementById(MODAL_ID);
        const titleEl = document.getElementById('pdfTitle');
        titleEl.textContent = title || 'Документ';
        document.getElementById('pdfDownload').href = url;

        modal.classList.add('is-open');
        modal.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';

        setState('Загрузка документа…', false);

        try {
            const html = await fetchDoc(url);
            if (seq !== openSeq) return; // пользователь уже открыл другой документ или закрыл окно
            if (!title) {
                const parsed = new DOMParser().parseFromString(html, 'text/html');
                const h1 = parsed.querySelector('h1');
                const t = (parsed.title || '').replace(/\s*—\s*Абсолем ПроРост$/, '');
                titleEl.textContent = (h1 && h1.textContent.trim()) || t || 'Документ';
            }
            renderDoc(html, url);
        } catch (err) {
            if (seq !== openSeq) return;
            setState('Не удалось загрузить документ. Попробуйте <a href="' + url + '" target="_blank" rel="noopener">открыть его в новой вкладке</a>.', true);
        }
    };

    const closePdf = () => {
        openSeq++;
        const m = document.getElementById(MODAL_ID);
        if (!m) return;
        m.classList.remove('is-open');
        m.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
        if (tocObserver) { tocObserver.disconnect(); tocObserver = null; }
        if (shadow) shadow.innerHTML = '';
        scroller = null;
    };

    document.addEventListener('click', (e) => {
        const t = e.target;
        if (!(t instanceof Element)) return;
        const docBtn = t.closest('[data-doc]');
        if (docBtn) { e.preventDefault(); openPdf(docBtn.getAttribute('data-doc'), docBtn.getAttribute('data-doc-title')); return; }
        const closeBtn = t.closest('[data-close="' + MODAL_ID + '"]');
        if (closeBtn) { e.preventDefault(); closePdf(); return; }
        if (t.id === MODAL_ID) closePdf();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const m = document.getElementById(MODAL_ID);
        if (m && m.classList.contains('is-open')) closePdf();
    });
    window.ObrazPdf = { rebind: mount, open: openPdf, close: closePdf };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
    else mount();
})();
