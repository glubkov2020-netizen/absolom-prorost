(function () {
    const toast = (msg) => {
        if (window.ObrazToast) window.ObrazToast.show(msg);
        else alert(msg);
    };

    const site = () => {
        try { return (window.ObrazStore && window.ObrazStore.load().site) || {}; } catch (e) { return {}; }
    };

    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // Доступные ошибки полей: aria-invalid + текст рядом с полем
    const fieldError = (field, msg) => {
        if (!field) return;
        const form = field.closest('form');
        const key = 'err-' + (form && form.id ? form.id : 'f') + '-' + (field.name || 'field');
        let el = document.getElementById(key);
        if (!el) {
            el = document.createElement('p');
            el.className = 'form__field-error';
            el.id = key;
            el.setAttribute('role', 'alert');
            const host = field.closest('label.form__label') || field;
            host.insertAdjacentElement('afterend', el);
        }
        el.textContent = msg;
        field.setAttribute('aria-invalid', 'true');
        const prev = field.getAttribute('aria-describedby') || '';
        if (!prev.split(/\s+/).includes(key)) field.setAttribute('aria-describedby', (prev + ' ' + key).trim());
    };
    const clearFieldError = (field) => {
        if (!field) return;
        const form = field.closest('form');
        const key = 'err-' + (form && form.id ? form.id : 'f') + '-' + (field.name || 'field');
        const el = document.getElementById(key);
        if (el) el.remove();
        field.removeAttribute('aria-invalid');
        const rest = (field.getAttribute('aria-describedby') || '').split(/\s+/).filter(x => x && x !== key).join(' ');
        if (rest) field.setAttribute('aria-describedby', rest); else field.removeAttribute('aria-describedby');
    };
    const clearFormErrors = (form) => {
        if (!form) return;
        form.querySelectorAll('[aria-invalid="true"]').forEach(clearFieldError);
        form.querySelectorAll('.form__field-error').forEach(n => n.remove());
    };

    const showSuccess = (form, opts) => {
        form.querySelectorAll('.form__success').forEach(n => n.remove());
        const s = site();
        const links = [];
        if (opts.withContacts) {
            if (s.telegram) links.push(`<a class="btn btn--primary" href="${esc(s.telegram)}" target="_blank" rel="noopener">Написать в Telegram <span class="btn__arrow">→</span></a>`);
            if (s.whatsapp) links.push(`<a class="btn btn--ghost" href="${esc(s.whatsapp)}" target="_blank" rel="noopener">WhatsApp</a>`);
        }
        const box = document.createElement('div');
        box.className = 'form__success';
        box.setAttribute('role', 'status');
        box.innerHTML = `
            <div class="form__success-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>
            </div>
            <h3>${esc(opts.title)}</h3>
            <p>${esc(opts.text)}</p>
            ${links.length ? `<div class="form__success-actions">${links.join('')}</div>` : ''}
            ${opts.copyText ? '<button type="button" class="btn btn--ghost form__copy">Скопировать текст отзыва</button>' : ''}
            <button type="button" class="form__again">${esc(opts.againLabel || 'Отправить ещё одну заявку')}</button>
        `;
        form.appendChild(box);
        form.classList.add('is-sent');
        const again = box.querySelector('.form__again');
        if (again) again.addEventListener('click', () => {
            form.classList.remove('is-sent');
            box.remove();
        });
        const copyBtn = box.querySelector('.form__copy');
        if (copyBtn) copyBtn.addEventListener('click', () => {
            const text = opts.copyText || '';
            const done = () => { toast('Текст отзыва скопирован — отправьте его в удобном мессенджере'); copyBtn.textContent = 'Скопировано ✓'; };
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => { try { window.prompt('Скопируйте текст отзыва:', text); } catch (e) {} });
            else { try { window.prompt('Скопируйте текст отзыва:', text); } catch (e) {} }
        });
    };

    // ===== ЧЕРНОВИК ФОРМЫ ЗАЯВКИ =====
    const DRAFT_KEY = 'obraz_contact_draft_v1';
    const readDraft = () => { try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (e) { return null; } };
    const writeDraft = (data) => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(data)); } catch (e) {} };
    const clearDraft = () => { try { localStorage.removeItem(DRAFT_KEY); } catch (e) {} };

    const saveRequest = (data) => {
        try {
            const KEY = 'obraz_requests_v1';
            const list = JSON.parse(localStorage.getItem(KEY) || '[]');
            list.unshift(Object.assign({ ts: new Date().toISOString() }, data));
            localStorage.setItem(KEY, JSON.stringify(list.slice(0, 30)));
        } catch (e) {}
    };

    // Доставка заявки/отзыва владельцу сайта.
    // 1) webhookUrl (Google Apps Script, Cloudflare Worker, Make и т.п.) — POST JSON;
    // 2) иначе FormSubmit AJAX на formEmail / site.email (кроме заглушки example.com).
    // Возвращает true, только если сервис подтвердил приём.
    const deliverLead = async (payload) => {
        const s = site();
        const webhook = String(s.webhookUrl || '').trim();
        const rawEmail = String(s.formEmail || '').trim() || String(s.email || '').trim();
        const email = /@example\.(com|org|net)$/i.test(rawEmail) || !/@/.test(rawEmail) ? '' : rawEmail;

        if (webhook) {
            try {
                const res = await fetch(webhook, {
                    method: 'POST',
                    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                    body: JSON.stringify(payload)
                });
                if (res.ok) return true;
            } catch (e) {}
        }
        if (email) {
            try {
                const res = await fetch('https://formsubmit.co/ajax/' + encodeURIComponent(email), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                    body: JSON.stringify(Object.assign({ _captcha: 'false', _template: 'table' }, payload))
                });
                if (res.ok) return true;
            } catch (e) {}
        }
        return false;
    };

    const contactForm = document.getElementById('contactForm');
    if (contactForm) {
        const FIELDS = ['name', 'contact', 'role', 'message'];

        // Восстанавливаем черновик после перезагрузки страницы
        const draft = readDraft();
        if (draft && typeof draft === 'object') {
            FIELDS.forEach(f => {
                const el = contactForm.querySelector('[name="' + f + '"]');
                if (el && draft[f] && !el.value) el.value = draft[f];
            });
        }

        let draftTimer = null;
        contactForm.addEventListener('input', (e) => {
            if (e.target && e.target.getAttribute && e.target.getAttribute('aria-invalid') === 'true') clearFieldError(e.target);
            clearTimeout(draftTimer);
            draftTimer = setTimeout(() => {
                const data = {};
                FIELDS.forEach(f => {
                    const el = contactForm.querySelector('[name="' + f + '"]');
                    if (el) data[f] = el.value;
                });
                writeDraft(data);
            }, 300);
        });

        contactForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const nameEl = contactForm.querySelector('[name="name"]');
            const contactEl = contactForm.querySelector('[name="contact"]');
            const roleEl = contactForm.querySelector('[name="role"]');
            const msgEl = contactForm.querySelector('[name="message"]');
            clearFormErrors(contactForm);
            const name = nameEl.value.trim();
            const contact = contactEl.value.trim();
            if (!name) { fieldError(nameEl, 'Пожалуйста, напишите, как к вам обращаться.'); toast('Пожалуйста, напишите, как к вам обращаться.'); nameEl.focus(); return; }
            if (!contact || contact.length < 3) { fieldError(contactEl, 'Проверьте телефон или мессенджер.'); toast('Проверьте телефон или мессенджер.'); contactEl.focus(); return; }

            const data = {
                name,
                contact,
                role: roleEl ? roleEl.value : '',
                message: msgEl ? msgEl.value.trim() : ''
            };

            const btn = contactForm.querySelector('button[type="submit"]');
            const orig = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = 'Отправляю…';

            const payload = Object.assign({
                _type: 'request',
                _subject: 'Новая заявка с сайта: ' + name,
                page: location.pathname,
                ts: new Date().toISOString()
            }, data);

            (async () => {
                const sent = await deliverLead(payload);
                btn.disabled = false;
                btn.innerHTML = orig;
                saveRequest(data);
                if (sent) {
                    toast('Заявка отправлена! Я свяжусь с вами в ближайшее время.');
                    contactForm.reset();
                    clearDraft();
                    // На обычной странице (не в превью и не в iframe) — страница «Спасибо»
                    const embedded = window.self !== window.top || new URLSearchParams(location.search).has('preview');
                    if (!embedded && /^https?:$/.test(location.protocol)) {
                        try { sessionStorage.setItem('obraz_thanks', JSON.stringify({ name: name, ts: Date.now() })); } catch (e) {}
                        location.href = 'thanks.html';
                        return;
                    }
                    showSuccess(contactForm, {
                        title: 'Спасибо, ' + name + '! Заявка отправлена',
                        text: 'Я свяжусь с вами в течение рабочего дня, чтобы обсудить запрос и подобрать удобный формат. Если хочется ответа быстрее — напишите в Telegram.',
                        withContacts: true
                    });
                } else {
                    showSuccess(contactForm, {
                        title: 'Почти готово, ' + name + '!',
                        text: 'Автоматическая отправка сейчас недоступна. Напишите, пожалуйста, в Telegram или на почту — так заявка точно дойдёт, а я отвечу быстрее.',
                        withContacts: true
                    });
                    toast('Не удалось отправить автоматически — напишите в Telegram или на почту.');
                }
            })();
        });
    }

    // ===== ПРЕДЗАПОЛНЕНИЕ ФОРМЫ (из навигатора) =====
    window.ObrazPrefill = (opts) => {
        const data = opts || {};
        const form = document.getElementById('contactForm');
        if (!form) {
            try { sessionStorage.setItem('obraz_prefill', JSON.stringify(data)); } catch (e) {}
            location.href = 'index.html#contact';
            return;
        }
        form.classList.remove('is-sent');
        form.querySelectorAll('.form__success').forEach(n => n.remove());
        const roleEl = form.querySelector('[name="role"]');
        const msgEl = form.querySelector('[name="message"]');
        const nameEl = form.querySelector('[name="name"]');
        const contactEl = form.querySelector('[name="contact"]');
        if (roleEl && data.role) roleEl.value = data.role;
        if (msgEl && data.message) msgEl.value = data.message;
        if (nameEl && data.name) nameEl.value = data.name;
        if (contactEl && data.contact) contactEl.value = data.contact;
        form.dispatchEvent(new Event('input', { bubbles: true }));
        form.classList.add('is-highlight');
        setTimeout(() => form.classList.remove('is-highlight'), 1800);
        const top = Math.max(0, form.getBoundingClientRect().top + window.scrollY - 90);
        try { window.scrollTo({ top, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, top); }
        setTimeout(() => {
            if (Math.abs(window.scrollY - top) > 140) window.scrollTo(0, top);
            if (nameEl && !nameEl.value) nameEl.focus({ preventScroll: true });
            else if (contactEl && !contactEl.value) contactEl.focus({ preventScroll: true });
        }, 650);
    };

    // Применяем отложенное предзаполнение после перехода на главную
    try {
        const pending = sessionStorage.getItem('obraz_prefill');
        if (pending && contactForm) {
            sessionStorage.removeItem('obraz_prefill');
            const p = JSON.parse(pending);
            const roleEl = contactForm.querySelector('[name="role"]');
            const msgEl = contactForm.querySelector('[name="message"]');
            const nameEl = contactForm.querySelector('[name="name"]');
            const contactEl = contactForm.querySelector('[name="contact"]');
            if (roleEl && p.role) roleEl.value = p.role;
            if (msgEl && p.message) msgEl.value = p.message;
            if (nameEl && p.name) nameEl.value = p.name;
            if (contactEl && p.contact) contactEl.value = p.contact;
        }
    } catch (e) {}

    const reviewForm = document.getElementById('reviewForm');
    if (reviewForm) {
        // Предзаполнение по ссылке-приглашению: reviews.html?review=1&name=Анна&role=...
        try {
            const qp = new URLSearchParams(location.search);
            if (qp.has('review') || qp.has('name')) {
                const nEl = reviewForm.querySelector('[name="name"]');
                const rEl = reviewForm.querySelector('[name="role"]');
                const nameQ = qp.get('name') || '';
                const roleQ = qp.get('role') || '';
                if (nEl && nameQ) nEl.value = nameQ;
                if (rEl && roleQ) rEl.value = roleQ;
                if (qp.has('review')) {
                    setTimeout(() => {
                        try {
                            const y = reviewForm.getBoundingClientRect().top + window.scrollY - 100;
                            window.scrollTo({ top: y, behavior: 'smooth' });
                        } catch (err) {}
                        reviewForm.classList.add('is-highlight');
                        setTimeout(() => reviewForm.classList.remove('is-highlight'), 1800);
                    }, 350);
                }
            }
        } catch (e) {}

        reviewForm.addEventListener('input', (e) => {
            if (e.target && e.target.getAttribute && e.target.getAttribute('aria-invalid') === 'true') clearFieldError(e.target);
        });
        reviewForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(reviewForm);
            const name = (fd.get('name') || '').toString().trim();
            const role = (fd.get('role') || '').toString().trim();
            const rating = Number(fd.get('rating')) || 5;
            const text = (fd.get('message') || '').toString().trim();
            clearFormErrors(reviewForm);
            const rNameEl = reviewForm.querySelector('[name="name"]');
            const rTextEl = reviewForm.querySelector('[name="message"]');
            if (!name) { fieldError(rNameEl, 'Пожалуйста, укажите имя.'); }
            if (!text) { fieldError(rTextEl, 'Напишите пару слов об отзыве.'); }
            if (!name || !text) { toast('Пожалуйста, заполните имя и текст отзыва.'); if (!name && rNameEl) rNameEl.focus(); else if (rTextEl) rTextEl.focus(); return; }

            const btn = reviewForm.querySelector('button[type="submit"]');
            const orig = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = 'Отправляю…';

            const payload = {
                _type: 'review',
                _subject: 'Новый отзыв с сайта (на модерацию)',
                name, role, rating, text,
                page: location.pathname,
                ts: new Date().toISOString()
            };

            (async () => {
                const sent = await deliverLead(payload);
                btn.disabled = false;
                btn.innerHTML = orig;
                if (sent) {
                    showSuccess(reviewForm, {
                        title: 'Спасибо, ' + name + '!',
                        text: 'Отзыв отправлен на модерацию. Он появится на сайте после согласования — если нужно что-то уточнить, я свяжусь с вами.',
                        againLabel: 'Написать ещё один отзыв'
                    });
                    toast('Спасибо! Отзыв отправлен на модерацию.');
                    reviewForm.reset();
                } else {
                    showSuccess(reviewForm, {
                        title: 'Спасибо, ' + name + '!',
                        text: 'Автоматическая отправка сейчас недоступна. Скопируйте текст отзыва и пришлите его в Telegram или на почту — я опубликую его после согласования.',
                        againLabel: 'Написать ещё один отзыв',
                        withContacts: true,
                        copyText: 'Отзыв о «Абсолем ПроРост»\nИмя: ' + name + (role ? '\nКто: ' + role : '') + '\nОценка: ' + rating + '/5\n' + text
                    });
                    toast('Не удалось отправить автоматически — напишите в Telegram или на почту.');
                }
            })();
        });
    }
})();
