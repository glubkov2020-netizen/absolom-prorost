(function () {
    const html = `
        <div class="modal journal-modal" id="journalModal" aria-hidden="true">
            <div class="modal__panel modal__panel--wide" role="dialog" aria-modal="true" aria-labelledby="journalTitle">
                <button class="modal__close" data-close="journalModal" aria-label="Закрыть">×</button>
                <p class="modal__eyebrow" id="journalDate">Журнал</p>
                <h2 class="modal__title" id="journalTitle">Заголовок</h2>
                <div class="journal-modal__meta">
                    <span id="journalRead"></span>
                    <div class="journal-modal__share-row">
                        <a class="journal-modal__share journal-modal__share--tg" id="journalShareTg" href="#" target="_blank" rel="noopener">Telegram</a>
                        <a class="journal-modal__share journal-modal__share--wa" id="journalShareWa" href="#" target="_blank" rel="noopener">WhatsApp</a>
                        <button type="button" class="journal-modal__share" id="journalShare">Скопировать ссылку</button>
                    </div>
                </div>
                <div class="journal-modal__body" id="journalBody"></div>
            </div>
        </div>
    `;
    let currentIdx = -1;

    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

    const mount = () => {
        if (document.getElementById('journalModal')) return;
        const wrap = document.createElement('div');
        wrap.innerHTML = html;
        document.body.appendChild(wrap);
    };

    const readMinutes = (text) => Math.max(1, Math.round(String(text || '').split(/\s+/).filter(Boolean).length / 180));

    const open = (idx) => {
        if (!window.ObrazStore) return;
        mount();
        const d = window.ObrazStore.load();
        const item = d.journalPage?.items?.[idx];
        if (!item) return;
        currentIdx = idx;
        document.getElementById('journalDate').textContent = item.date || 'Журнал';
        document.getElementById('journalTitle').textContent = item.title || '';
        const body = (item.body || item.excerpt || '').trim();
        const html = body.split(/\n{2,}/)
            .map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`)
            .join('');
        document.getElementById('journalBody').innerHTML = html || '<p>Полный текст пока не добавлен.</p>';
        const meta = document.getElementById('journalRead');
        if (meta) meta.textContent = '≈ ' + readMinutes(body) + ' мин чтения';
        updateShareLinks(idx, item.title || '');
        const m = document.getElementById('journalModal');
        m.classList.add('is-open');
        m.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
        try { history.replaceState(null, '', '#journal-' + idx); } catch (e) {}
    };

    const close = () => {
        const m = document.getElementById('journalModal');
        if (!m) return;
        m.classList.remove('is-open');
        m.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
        currentIdx = -1;
        if (location.hash.indexOf('#journal-') === 0) {
            try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
        }
    };

    const shareUrl = (idx) => location.href.split('#')[0] + '#journal-' + idx;
    const updateShareLinks = (idx, title) => {
        const url = shareUrl(idx);
        const text = title + ' — Абсолем ПроРост';
        const tg = document.getElementById('journalShareTg');
        const wa = document.getElementById('journalShareWa');
        if (tg) tg.href = 'https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(text);
        if (wa) wa.href = 'https://wa.me/?text=' + encodeURIComponent(text + ' ' + url);
    };

    const share = () => {
        if (currentIdx < 0) return;
        const url = shareUrl(currentIdx);
        const done = () => window.ObrazToast && window.ObrazToast.show('Ссылка на статью скопирована');
        if (navigator.share && matchMedia('(pointer: coarse)').matches) {
            navigator.share({ title: document.getElementById('journalTitle').textContent, url }).catch(() => {});
            return;
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(url).then(done).catch(() => window.prompt('Скопируйте ссылку:', url));
        } else {
            window.prompt('Скопируйте ссылку:', url);
        }
    };

    const openFromHash = () => {
        const m = /^#journal-(\d+)$/.exec(location.hash);
        if (m) open(Number(m[1]));
    };

    document.addEventListener('click', (e) => {
        const t = e.target;
        if (!(t instanceof Element)) return;
        const card = t.closest('[data-journal-read]');
        if (card) { e.preventDefault(); open(Number(card.dataset.journalRead)); return; }
        if (t.closest('[data-close="journalModal"]')) { e.preventDefault(); close(); return; }
        if (t.id === 'journalShare') { e.preventDefault(); share(); return; }
        if (t.id === 'journalModal') close();
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    window.addEventListener('hashchange', () => {
        const m = /^#journal-(\d+)$/.exec(location.hash);
        if (m) open(Number(m[1]));
    });
    window.ObrazJournalModal = { open, close, rebind: mount };
    document.addEventListener('DOMContentLoaded', () => { mount(); setTimeout(openFromHash, 600); });
})();
