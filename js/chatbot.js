(function () {
    const STORAGE_KEY = 'obraz_chat_state_v4';
    const LEGACY_KEY = 'obraz_chat_state_v3';
    const REQUESTS_KEY = 'obraz_requests_v1';

    const loadSaved = () => {
        try {
            const raw = sessionStorage.getItem(STORAGE_KEY) || sessionStorage.getItem(LEGACY_KEY);
            if (!raw) return null;
            const p = JSON.parse(raw);
            if (!p || !Array.isArray(p.history)) return null;
            return p;
        } catch (e) { return null; }
    };
    const saved = loadSaved();

    const state = {
        open: false,
        greeted: saved ? !!saved.greeted : false,
        lastTopic: saved ? saved.lastTopic || null : null,
        userName: saved ? saved.userName || null : null,
        history: saved && Array.isArray(saved.history) ? saved.history : [],
        flow: saved && saved.flow && typeof saved.flow === 'object' ? saved.flow : null,
        quiz: saved && saved.quiz && typeof saved.quiz === 'object' ? saved.quiz : null,
        lastSendTs: 0
    };

    const persist = () => {
        try {
            sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
                greeted: state.greeted,
                lastTopic: state.lastTopic,
                userName: state.userName,
                history: state.history.slice(-60),
                flow: state.flow,
                quiz: state.quiz
            }));
        } catch (e) {}
    };
    const clearSaved = () => {
        try { sessionStorage.removeItem(STORAGE_KEY); sessionStorage.removeItem(LEGACY_KEY); } catch (e) {}
    };

    const ICON_EXPAND = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14v6h6M20 10V4h-6M14 4l6 6M10 20l-6-6"/></svg>';
    const ICON_COLLAPSE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10V4h6M20 14v6h-6M14 20l6-6M10 4l-6 6"/></svg>';
    const ICON_CHAT = '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" fill="currentColor" transform="translate(0 .7)" d="M8 4.8h8a5 5 0 0 1 5 5v2a5 5 0 0 1-5 5h-2.4L12 20.4l-1.6-3.6H8a5 5 0 0 1-5-5v-2a5 5 0 0 1 5-5zM7.6 9.55a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5zM12 9.55a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5zM16.4 9.55a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5z"/></svg>';

    const html = `
        <button class="chat-launcher" id="chatLauncher" type="button" aria-label="Открыть помощника">
            <span class="chat-launcher__icon" aria-hidden="true">${ICON_CHAT}</span>
            <span class="chat-launcher__pulse"></span>
            <span class="chat-launcher__badge">1</span>
        </button>
        <button class="chat-teaser" id="chatTeaser" type="button" hidden>
            <span class="chat-teaser__avatar" aria-hidden="true">А</span>
            <span class="chat-teaser__text">Подберу формат и оформлю заявку прямо в чате</span>
        </button>
        <div class="chat-panel" id="chatPanel" aria-hidden="true" role="dialog" aria-label="Помощник по сайту">
            <div class="chat-panel__head">
                <div class="chat-panel__avatar">А</div>
                <div class="chat-panel__who">
                    <p class="chat-panel__name">Помощник Абсолем ПроРост</p>
                    <p class="chat-panel__status"><span class="chat-panel__dot"></span>на связи · подскажу и помогу записаться</p>
                </div>
                <button type="button" class="chat-panel__expand" id="chatExpand" aria-label="Развернуть" title="Развернуть">${ICON_EXPAND}</button>
                <button type="button" class="chat-panel__reset" id="chatReset" aria-label="Начать заново" title="Начать заново">↺</button>
                <button type="button" class="chat-panel__close" id="chatClose" aria-label="Закрыть">×</button>
            </div>
            <div class="chat-panel__body" id="chatBody" aria-live="polite"></div>
            <div class="chat-panel__suggest" id="chatSuggest"></div>
            <div class="chat-panel__quick">
                <button type="button" class="chat-quick-btn chat-quick-btn--primary" id="chatSignup">Записаться</button>
                <button type="button" class="chat-quick-btn" id="chatQuizBtn">Подобрать формат</button>
                <a class="chat-quick-btn" id="chatTelegram" href="#" target="_blank" rel="noopener">Telegram</a>
            </div>
            <form class="chat-panel__form" id="chatForm">
                <input type="text" id="chatInput" class="chat-panel__input" placeholder="Спросите что-нибудь…" autocomplete="off" aria-label="Сообщение" maxlength="400">
                <button type="submit" class="chat-panel__send" aria-label="Отправить">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 5l7 7-7 7"/></svg>
                </button>
            </form>
        </div>
    `;

    const data = () => (window.ObrazStore ? window.ObrazStore.load() : {}) || {};
    const escapeHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // =========================================================
    // Умное распознавание: нормализация, стемминг, раскладка, опечатки
    // =========================================================
    const norm = (s) => String(s || '')
        .toLowerCase()
        .replace(/ё/g, 'е')
        .replace(/[^\wа-я\s]/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const STOP = new Set(['и', 'в', 'во', 'на', 'не', 'что', 'как', 'мне', 'мы', 'вы', 'он', 'она', 'они', 'это', 'а', 'но', 'или', 'для', 'по', 'с', 'со', 'к', 'ко', 'у', 'о', 'об', 'от', 'до', 'за', 'из', 'же', 'ли', 'бы', 'то', 'так', 'вот', 'уже', 'еще', 'ну', 'да', 'нет', 'можно', 'есть', 'подскажите', 'скажите', 'пожалуйста', 'здравствуйте', 'привет', 'добрый', 'день', 'вечер', 'утро', 'the', 'a', 'to', 'i', 'of', 'is', 'are', 'my', 'me', 'you', 'your']);

    const ENDINGS = ['иями', 'ями', 'ами', 'ией', 'иях', 'ого', 'его', 'ому', 'ему', 'ыми', 'ими', 'ах', 'ях', 'ов', 'ев', 'ой', 'ей', 'ую', 'юю', 'ая', 'яя', 'ое', 'ее', 'ие', 'ые', 'ым', 'им', 'ом', 'ем', 'ам', 'ям', 'у', 'ю', 'а', 'я', 'о', 'е', 'ы', 'и', 'ь', 'й'];
    const stem = (w) => {
        if (w.length < 4) return w;
        for (const e of ENDINGS) {
            if (w.length - e.length >= 3 && w.endsWith(e)) return w.slice(0, w.length - e.length);
        }
        return w;
    };

    const lev = (a, b) => {
        const m = a.length, n = b.length;
        if (Math.abs(m - n) > 2) return 3;
        const dp = Array.from({ length: m + 1 }, (_, i) => [i]);
        for (let j = 1; j <= n; j++) dp[0][j] = j;
        for (let i = 1; i <= m; i++) {
            for (let j = 1; j <= n; j++) {
                dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            }
        }
        return dp[m][n];
    };

    // Если текст набрали в английской раскладке («crjkrj cnhjbn» → «сколько стоит»)
    const LAYOUT = { q: 'й', w: 'ц', e: 'у', r: 'к', t: 'е', y: 'н', u: 'г', i: 'ш', o: 'щ', p: 'з', '[': 'х', ']': 'ъ', a: 'ф', s: 'ы', d: 'в', f: 'а', g: 'п', h: 'р', j: 'о', k: 'л', l: 'д', ';': 'ж', "'": 'э', z: 'я', x: 'ч', c: 'с', v: 'м', b: 'и', n: 'т', m: 'ь', ',': 'б', '.': 'ю' };
    const fromLayout = (s) => {
        if (!s || /[а-яё]/.test(s) || !/[a-z]/.test(s)) return '';
        let out = '';
        for (const ch of s) {
            if (ch === ' ') { out += ' '; continue; }
            if (LAYOUT[ch]) out += LAYOUT[ch];
        }
        return norm(out);
    };

    const tokensOf = (nq) => nq.split(' ').filter(w => w.length >= 2 && !STOP.has(w)).map(w => ({ raw: w, stem: stem(w) }));

    const wordHit = (tk, root) => {
        if (tk.raw === root || tk.stem === root) return true;
        if (tk.raw.startsWith(root) || tk.stem.startsWith(root)) return true;
        if (root.length >= 5 && tk.stem.length >= 5 && lev(tk.stem, root) <= 1) return true;
        return false;
    };

    // =========================================================
    // Разметка сообщений
    // =========================================================
    const fmtTime = (ts) => {
        try { return new Date(ts || Date.now()).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; }
    };

    const scrollToBottom = () => {
        const body = document.getElementById('chatBody');
        if (body) body.scrollTo({ top: body.scrollHeight, behavior: 'smooth' });
    };

    const setSuggestions = (list) => {
        const box = document.getElementById('chatSuggest');
        if (!box) return;
        const uniq = [...new Set((list || []).filter(Boolean))];
        box.innerHTML = uniq.map(s => `<button type="button" class="chat-suggest" data-suggest="${escapeHtml(s)}">${escapeHtml(s)}</button>`).join('');
        if (window.ObrazMarkScrollX) { requestAnimationFrame(window.ObrazMarkScrollX); setTimeout(window.ObrazMarkScrollX, 120); }
    };

    const actionsHtml = (actions) => {
        if (!actions || !actions.length) return '';
        return `<div class="chat-msg__actions">${actions.map(a => {
            const cls = 'chat-msg__action' + (a.primary ? ' chat-msg__action--primary' : '');
            const prefill = a.prefill ? ` data-prefill="${escapeHtml(JSON.stringify(a.prefill))}"` : '';
            if (a.action) {
                return `<button type="button" class="${cls}" data-chat-action="${escapeHtml(a.action)}"${prefill}>${escapeHtml(a.label)}</button>`;
            }
            const ext = /^https?:\/\//.test(a.href || '') ? ' target="_blank" rel="noopener"' : '';
            return `<a href="${escapeHtml(a.href || '#')}" class="${cls}"${prefill}${ext}>${escapeHtml(a.label)}</a>`;
        }).join('')}</div>`;
    };

    const addMsg = (text, who = 'bot', actions = null) => {
        const body = document.getElementById('chatBody');
        if (!body) return;
        const ts = Date.now();
        const el = document.createElement('div');
        el.className = `chat-msg chat-msg--${who}`;
        el.innerHTML = `<div class="chat-msg__bubble">${text}${actionsHtml(actions)}<span class="chat-msg__time">${fmtTime(ts)}</span></div>`;
        body.appendChild(el);
        requestAnimationFrame(() => { el.classList.add('is-visible'); scrollToBottom(); });
        state.history.push({ who, text, actions: actions || null, ts });
        persist();
    };

    const showTyping = () => {
        const body = document.getElementById('chatBody');
        if (!body) return null;
        const el = document.createElement('div');
        el.className = 'chat-msg chat-msg--bot chat-typing';
        el.innerHTML = '<div class="chat-msg__bubble"><span></span><span></span><span></span></div>';
        body.appendChild(el);
        requestAnimationFrame(() => { el.classList.add('is-visible'); scrollToBottom(); });
        return el;
    };
    const hideTyping = (el) => {
        if (!el) return;
        el.classList.remove('is-visible');
        setTimeout(() => el.remove(), 200);
    };

    const greetByTime = () => {
        const h = new Date().getHours();
        if (h < 6) return 'Доброй ночи';
        if (h < 12) return 'Доброе утро';
        if (h < 18) return 'Добрый день';
        return 'Добрый вечер';
    };

    const suggestionsDefault = ['Подобрать формат', 'Записаться', 'Для подростка', 'Смена профессии', 'Стоимость', 'Документы'];

    // =========================================================
    // Заявка прямо в чате
    // =========================================================
    const CONTACT_RE = /(?:\+?\d[\d\s\-()]{8,}\d)|(?:[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})|(?:@[a-zA-Z0-9_]{4,})/;

    const TOPIC_CHIPS = [
        { label: 'Родитель ребёнка 7–11 лет', role: 'parent', message: 'Ребёнок 7–11 лет: хочу обсудить учёбу, уверенность и учебную мотивацию.' },
        { label: 'Родитель подростка', role: 'parent', message: 'Подросток: выбор профиля, вуза или СПО, подготовка к экзаменам.' },
        { label: 'Я подросток', role: 'teen', message: 'Хочу выбрать профессию и понять, куда поступать.' },
        { label: 'Студент', role: 'student', message: 'Учусь в вузе или колледже: хочу проверить направление и выбрать первые шаги.' },
        { label: 'Взрослый: смена профессии', role: 'adult', message: 'Думаю о смене профессии или карьерном росте.' },
        { label: 'Просто консультация', role: '', message: 'Хочу обсудить консультацию и подходящий формат.' }
    ];
    const FORMAT_CHIPS = [
        { label: 'Онлайн', value: 'Онлайн' },
        { label: 'Офлайн', value: 'Офлайн' },
        { label: 'Ещё не решил(а)', value: 'Обсудим' }
    ];
    const ROLE_LABELS = { parent: 'Родитель', teen: 'Подросток', student: 'Студент', adult: 'Взрослый' };

    const roleFromText = (t) => {
        const n = norm(t);
        if (/родител|мама|мать|папа|отец|опекун/.test(n)) return 'parent';
        if (/подрост|школьн|старшекл/.test(n)) return 'teen';
        if (/студент/.test(n)) return 'student';
        if (/взросл|карьер|смен.*професс/.test(n)) return 'adult';
        return '';
    };

    const siteContacts = () => {
        const s = data().site || {};
        const email = /@example\./i.test(String(s.email || '')) ? '' : String(s.email || '').trim();
        return { email, telegram: s.telegram || '', whatsapp: s.whatsapp || '' };
    };

    const leadActionsForContact = () => {
        const c = siteContacts();
        const out = [];
        if (c.telegram) out.push({ label: 'Telegram', href: c.telegram });
        if (c.whatsapp) out.push({ label: 'WhatsApp', href: c.whatsapp });
        if (c.email) out.push({ label: 'Написать на почту', href: 'mailto:' + c.email });
        return out;
    };

    const saveRequestLocal = (dataReq) => {
        try {
            const list = JSON.parse(localStorage.getItem(REQUESTS_KEY) || '[]');
            list.unshift(Object.assign({ ts: new Date().toISOString() }, dataReq));
            localStorage.setItem(REQUESTS_KEY, JSON.stringify(list.slice(0, 30)));
        } catch (e) {}
    };

    const deliverLead = async (payload) => {
        const s = data().site || {};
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

    let leadSending = false;

    const setInputPlaceholder = (text) => {
        const input = document.getElementById('chatInput');
        if (input) input.placeholder = text || 'Спросите что-нибудь…';
    };

    const syncInputMode = () => {
        if (state.flow) {
            const step = state.flow.step;
            if (step === 'name') setInputPlaceholder('Ваше имя');
            else if (step === 'contact') setInputPlaceholder('Телефон, e-mail, Telegram или WhatsApp');
            else if (step === 'topic') setInputPlaceholder('Коротко о запросе или выберите вариант');
            else if (step === 'format') setInputPlaceholder('Онлайн, офлайн или «ещё не решил(а)»');
            else setInputPlaceholder('Нажмите «Отправить заявку» или напишите «отмена»');
        } else if (state.quiz) {
            setInputPlaceholder('Выберите вариант или напишите ответ');
        } else {
            setInputPlaceholder('Спросите что-нибудь…');
        }
    };

    const leadNextStep = (lead) => {
        if (!lead.data.name) return 'name';
        if (!lead.data.contact) return 'contact';
        if (!lead.data.message) return 'topic';
        if (!lead.data.format) return 'format';
        return 'confirm';
    };

    const leadSummaryHtml = (f) => {
        const d = f.data;
        return `<div class="chat-lead-card">
            <p class="chat-lead-card__title">Проверьте заявку</p>
            <p class="chat-lead-card__row"><span>Имя</span><strong>${escapeHtml(d.name)}</strong></p>
            <p class="chat-lead-card__row"><span>Контакт</span><strong>${escapeHtml(d.contact)}</strong></p>
            ${d.role ? `<p class="chat-lead-card__row"><span>Кто вы</span><strong>${escapeHtml(ROLE_LABELS[d.role] || d.role)}</strong></p>` : ''}
            <p class="chat-lead-card__row"><span>Запрос</span><strong>${escapeHtml(d.message)}</strong></p>
            ${d.format ? `<p class="chat-lead-card__row"><span>Формат</span><strong>${escapeHtml(d.format)}</strong></p>` : ''}
            <p class="chat-lead-card__note">Нажимая «Отправить заявку», вы даёте согласие на обработку персональных данных согласно <a href="documents.html" target="_blank" rel="noopener">политике обработки персональных данных</a>.</p>
        </div>`;
    };

    const flowPrompt = () => {
        const f = state.flow;
        if (!f) return;
        f.step = leadNextStep(f);
        syncInputMode();
        if (f.step === 'name') {
            setSuggestions(['Отмена']);
            addMsg('Оформлю заявку прямо здесь — это займёт меньше минуты. <strong>Как вас зовут?</strong>');
        } else if (f.step === 'contact') {
            setSuggestions(['Отмена']);
            addMsg(`${escapeHtml(f.data.name)}, как с вами связаться? Подойдёт телефон, e-mail, Telegram или WhatsApp — напишите один удобный способ.`);
        } else if (f.step === 'topic') {
            setSuggestions(TOPIC_CHIPS.map(c => c.label).concat('Отмена'));
            addMsg('Коротко о запросе: кто вы и что важно решить? Выберите вариант ниже или напишите своими словами.');
        } else if (f.step === 'format') {
            setSuggestions(FORMAT_CHIPS.map(c => c.label).concat('Отмена'));
            addMsg('Как удобнее встречаться?');
        } else if (f.step === 'confirm') {
            setSuggestions([]);
            addMsg(leadSummaryHtml(f), 'bot', [
                { label: 'Отправить заявку', action: 'lead-send', primary: true },
                { label: 'Изменить данные', action: 'lead-edit' },
                { label: 'Отмена', action: 'lead-cancel' }
            ]);
        }
    };

    const startLead = (prefill) => {
        if (state.quiz) state.quiz = null;
        const p = prefill || {};
        state.flow = {
            type: 'lead',
            step: '',
            data: {
                name: String(p.name || state.userName || '').trim(),
                contact: String(p.contact || '').trim(),
                role: p.role || '',
                message: p.message || '',
                format: p.format || ''
            }
        };
        persist();
        flowPrompt();
    };

    const cancelFlow = (msg) => {
        state.flow = null;
        persist();
        syncInputMode();
        setSuggestions(suggestionsDefault);
        addMsg(msg || 'Хорошо, заявку отменил. Спросите что угодно — подскажу по сайту.');
    };

    const submitLead = async () => {
        const f = state.flow;
        if (!f || leadSending) return;
        leadSending = true;
        const d = f.data;
        const payload = {
            _type: 'request',
            _subject: 'Новая заявка из чата: ' + d.name,
            source: 'chat',
            page: location.pathname,
            ts: new Date().toISOString(),
            name: d.name,
            contact: d.contact,
            role: d.role || '',
            message: d.message + (d.format ? ' (формат: ' + d.format + ')' : '')
        };
        const typing = showTyping();
        let sent = false;
        try { sent = await deliverLead(payload); } catch (e) { sent = false; }
        saveRequestLocal({ name: d.name, contact: d.contact, role: d.role || '', message: payload.message });
        if (window.ObrazAnalytics && window.ObrazAnalytics.event) window.ObrazAnalytics.event('chat-lead-sent', sent ? 'sent' : 'saved');
        hideTyping(typing);
        leadSending = false;
        state.flow = null;
        state.lastTopic = 'lead';
        persist();
        syncInputMode();
        const c = siteContacts();
        if (sent) {
            addMsg(`Спасибо, <strong>${escapeHtml(d.name)}</strong>! Заявка отправлена. Я свяжусь с вами в течение рабочего дня, чтобы обсудить запрос и подобрать удобный формат.`, 'bot', leadActionsForContact());
        } else {
            addMsg(`Спасибо, <strong>${escapeHtml(d.name)}</strong>! Заявка сохранена, но автоматическая отправка сейчас недоступна. Чтобы точно достучаться до меня, напишите в Telegram или на почту${c.email ? ' (<strong>' + escapeHtml(c.email) + '</strong>)' : ''} — так заявка точно дойдёт.`, 'bot', leadActionsForContact());
        }
        setSuggestions(suggestionsDefault);
    };

    const handleLeadInput = (raw) => {
        const f = state.flow;
        if (!f) return;
        const text = String(raw || '').trim();
        const n = norm(text);
        if (/^(отмена|отменить|стоп|назад в меню|нет спасибо|передумал|передумала)$/.test(n)) { cancelFlow(); return; }

        if (f.step === 'name') {
            if (text.length < 2 || text.length > 60 || /\d{3,}/.test(text)) {
                addMsg('Напишите, пожалуйста, имя — так я буду знать, как к вам обращаться.');
                return;
            }
            f.data.name = text;
            state.userName = text;
            persist();
            flowPrompt();
            return;
        }
        if (f.step === 'contact') {
            const m = text.match(CONTACT_RE);
            const contact = m ? m[0] : text;
            if (!m && text.length < 4) {
                addMsg('Проверьте контакт: например, <strong>+7 900 123-45-67</strong>, <strong>name@mail.ru</strong> или <strong>@nickname</strong>.');
                return;
            }
            f.data.contact = contact;
            persist();
            flowPrompt();
            return;
        }
        if (f.step === 'topic') {
            const chip = TOPIC_CHIPS.find(c => norm(c.label) === n || c.label === text);
            if (chip) {
                f.data.role = chip.role;
                f.data.message = chip.message;
            } else if (text.length >= 3) {
                f.data.role = roleFromText(text);
                f.data.message = text.slice(0, 300);
            } else {
                addMsg('Напишите пару слов о запросе или выберите вариант ниже.');
                return;
            }
            persist();
            flowPrompt();
            return;
        }
        if (f.step === 'format') {
            const chip = FORMAT_CHIPS.find(c => norm(c.label) === n || c.label === text);
            if (chip) f.data.format = chip.value;
            else if (/онлайн|дистанц|видео|зум|zoom|телеграм|telegram|вотс|whatsapp/.test(n)) f.data.format = 'Онлайн';
            else if (/офлайн|очно|лично|встрет|город/.test(n)) f.data.format = 'Офлайн';
            else if (/не знаю|не решил|решила|пока|любой|разницы|важно|обсудим/.test(n)) f.data.format = 'Обсудим';
            else if (text.length <= 40) f.data.format = text;
            else { addMsg('Выберите формат кнопкой ниже или напишите «онлайн», «офлайн» или «ещё не решил(а)».'); return; }
            persist();
            flowPrompt();
            return;
        }
        // confirm
        if (/отправ|подтверд|все верно|всё верно|верно|отправляй/.test(n)) { submitLead(); return; }
        if (/измени/.test(n)) { f.step = 'name'; persist(); flowPrompt(); return; }
        // иначе пользователь дополняет запрос
        f.data.message = (f.data.message ? f.data.message + '. ' : '') + text.slice(0, 200);
        persist();
        flowPrompt();
    };

    // =========================================================
    // Мини-навигатор прямо в чате
    // =========================================================
    const QUIZ_Q = [
        {
            id: 'who', q: 'Кто вы?', opts: [
                { v: 'kid', l: 'Родитель ребёнка 7–11 лет' },
                { v: 'teen', l: 'Родитель подростка' },
                { v: 'teen', l: 'Подросток / старшеклассник' },
                { v: 'student', l: 'Студент' },
                { v: 'adult', l: 'Взрослый, думаю о смене профессии' }
            ]
        },
        {
            id: 'goal', q: 'Что сейчас важнее всего?', opts: [
                { v: 'clarity', l: 'Понять сильные стороны и интересы' },
                { v: 'choice', l: 'Выбрать вуз, СПО или профиль' },
                { v: 'motivation', l: 'Вернуть мотивацию к учёбе' },
                { v: 'career', l: 'Построить план карьерного перехода' }
            ]
        },
        {
            id: 'format', q: 'Как удобнее встречаться?', opts: [
                { v: 'online', l: 'Онлайн — из любого города' },
                { v: 'offline', l: 'Офлайн — по договорённости' },
                { v: 'any', l: 'Пока не знаю, обсудим' }
            ]
        }
    ];

    const quizPrompt = () => {
        const z = state.quiz;
        if (!z) return;
        const q = QUIZ_Q[z.step];
        if (!q) { finishQuiz(); return; }
        syncInputMode();
        setSuggestions(q.opts.map(o => o.l).concat('Отмена'));
        addMsg(`<strong>Вопрос ${z.step + 1} из ${QUIZ_Q.length}.</strong> ${escapeHtml(q.q)}`);
    };

    const startQuiz = () => {
        if (state.flow) {
            addMsg('Сейчас мы оформляем заявку. Допишите её или напишите «отмена» — и сразу запущу навигатор.');
            return;
        }
        state.quiz = { step: 0, answers: {} };
        persist();
        addMsg('Подберу подходящий формат за 30 секунд — задам три коротких вопроса.');
        quizPrompt();
    };

    const finishQuiz = () => {
        const z = state.quiz || { answers: {} };
        const d = data();
        const who = z.answers.who || 'teen';
        const res = (d.quiz && d.quiz.results && d.quiz.results[who]) || {};
        const goal = QUIZ_Q[1].opts.find(o => o.v === z.answers.goal);
        const formatLbl = { online: 'Онлайн', offline: 'Офлайн', any: 'Обсудим' }[z.answers.format] || '';
        state.quiz = null;
        state.lastTopic = who === 'adult' ? 'adult' : who === 'kid' ? 'kids' : who === 'student' ? 'student' : 'teen';
        persist();
        syncInputMode();
        const steps = (res.steps || []).map(s => `<li>${escapeHtml(s)}</li>`).join('');
        const msg = `${res.badge ? `<span class="chat-result__badge">${escapeHtml(res.badge)}</span>` : ''}<strong>${escapeHtml(res.title || 'Рекомендация')}</strong><br>${escapeHtml(res.text || '')}${steps ? `<ul class="chat-msg__list">${steps}</ul>` : ''}`;
        const roleMap = { kid: 'parent', teen: 'parent', adult: 'adult', student: 'student' };
        const prefill = {
            role: roleMap[who] || 'parent',
            message: `Интересует «${res.title || 'консультация'}».${goal ? ' Запрос: ' + goal.l + '.' : ''}${formatLbl ? ' Формат: ' + formatLbl + '.' : ''}`,
            format: formatLbl
        };
        addMsg(msg, 'bot', [
            { label: res.cta || 'Записаться на встречу', action: 'signup', primary: true, prefill },
            { label: 'Пройти на странице', href: 'index.html#quiz' }
        ]);
        setSuggestions(['Записаться', 'Сколько стоит?', 'Как проходит?', 'Документы']);
    };

    const handleQuizInput = (raw) => {
        const z = state.quiz;
        if (!z) return;
        const n = norm(raw);
        if (/^(отмена|отменить|стоп)$/.test(n)) {
            state.quiz = null;
            persist();
            syncInputMode();
            setSuggestions(suggestionsDefault);
            addMsg('Хорошо, навигатор остановил. Спросите что угодно.');
            return;
        }
        const q = QUIZ_Q[z.step];
        if (!q) { finishQuiz(); return; }
        const text = String(raw || '').trim();
        let opt = q.opts.find(o => norm(o.l) === n);
        if (!opt && /^\d+$/.test(n)) opt = q.opts[Number(n) - 1];
        if (!opt) {
            opt = q.opts.find(o => {
                const l = norm(o.l);
                return l.includes(n) || n.includes(l) || l.split(' ').filter(w => w.length >= 4).some(w => n.includes(w));
            });
        }
        if (!opt) {
            addMsg('Не разобрал вариант — выберите один из предложенных ниже или напишите «отмена».');
            return;
        }
        z.answers[q.id] = opt.v;
        z.step += 1;
        persist();
        if (z.step >= QUIZ_Q.length) finishQuiz();
        else quizPrompt();
    };

    // =========================================================
    // Интенты
    // =========================================================
    const topicMessages = {
        teen: 'Хочу обсудить профориентацию подростка: выбор профиля, вуза и подготовку к экзаменам.',
        exams: 'Хочу обсудить стратегию поступления: подбор вузов, баллы ЕГЭ/ОГЭ, бюджет или целевой набор.',
        adult: 'Хочу обсудить смену профессии или карьерный рост.',
        kids: 'Хочу обсудить занятия для ребёнка: уверенность, интересы и учебная мотивация.',
        student: 'Хочу проверить направление обучения и выбрать первые шаги в профессии.',
        price: 'Хочу узнать стоимость консультации и подходящий формат.',
        duration: 'Хочу понять, сколько встреч понадобится в моей ситуации.',
        default: 'Хочу записаться на консультацию.'
    };
    const topicRoles = { teen: 'parent', exams: 'parent', kids: 'parent', student: 'student', adult: 'adult', price: 'parent', duration: 'parent' };
    const prefillFor = (topic, extra) => Object.assign({
        role: topicRoles[topic] || undefined,
        message: topicMessages[topic] || topicMessages.default
    }, extra || {});

    const directionsFind = (d, root) => (d.directions && d.directions.items || []).find(it => norm(it.title).includes(root));
    const faqFind = (d, re) => (d.faq && d.faq.items || []).find(f => re.test(norm(f.q)));

    const scenarios = [
        {
            id: 'greet', weight: 10,
            phrases: ['привет', 'здравствуй', 'добрый день', 'добрый вечер', 'доброе утро', 'доброй ночи', 'хай', 'приветствую', 'hello', 'hi '],
            reply: () => ({
                text: `${greetByTime()}! Я помощник сайта «Абсолем ПроРост». Подскажу, что подойдёт именно вам, и оформлю заявку прямо здесь — без перехода на другие страницы. Чем помочь?`,
                suggest: suggestionsDefault
            })
        },
        {
            id: 'thanks', weight: 9,
            phrases: ['спасибо', 'благодарю', 'класс', 'круто', 'супер', 'отлично', 'спс', 'пасиб', 'thanks'],
            reply: () => ({ text: 'Рад помочь! Если появятся ещё вопросы — спрашивайте. Можно сразу оформить заявку: нажмите «Записаться» внизу.', suggest: ['Записаться', 'Сколько стоит?', 'Документы'] })
        },
        {
            id: 'bye', weight: 8,
            phrases: ['до свидания', 'пока', 'всего доброго', 'увидимся'],
            reply: () => ({ text: 'Хорошего дня! Если что-то понадобится — я всегда здесь.', suggest: suggestionsDefault })
        },
        {
            id: 'capabilities', weight: 9,
            phrases: ['что умеешь', 'что можешь', 'чем поможешь', 'что ты умеешь', 'ваши возможности', 'возможности', 'что знаешь', 'умеешь делать', 'можешь делать'],
            words: ['умеешь', 'умеет', 'help'],
            reply: () => ({
                text: 'Могу:<br>• подобрать подходящий формат за 3 вопроса<br>• рассказать про направления, услуги, стоимость и длительность<br>• помочь с выбором вуза, профориентацией, мотивацией и сменой профессии<br>• оформить заявку прямо в чате<br>• найти документы, отзывы и статьи журнала',
                actions: [
                    { label: 'Подобрать формат', action: 'quiz', primary: true },
                    { label: 'Оформить заявку', action: 'signup' }
                ],
                suggest: ['Подобрать формат', 'Стоимость', 'Для подростка', 'Документы']
            })
        },
        {
            id: 'navigator', weight: 9,
            phrases: ['навигатор', 'подобрать формат', 'подобрать направление', 'какой формат', 'не знаю с чего', 'не могу определиться', 'не понимаю что делать', 'куда идти', 'что выбрать', 'запутался', 'запуталась'],
            reply: () => ({
                text: 'Предлагаю пройти короткий навигатор — он подберёт подходящее направление и следующий шаг за 3 вопроса прямо здесь, в чате.',
                actions: [{ label: 'Пройти навигатор', action: 'quiz', primary: true }],
                suggest: ['Записаться', 'Для подростка', 'Смена профессии', 'Стоимость']
            })
        },
        {
            id: 'signup', weight: 9,
            phrases: ['записаться', 'запись', 'заявка', 'заявку', 'оставить заявку', 'хочу на консультацию', 'хочу консультацию', 'записаться на консультацию', 'как начать', 'с чего начать', 'хочу начать', 'забронировать'],
            words: ['запис', 'заявк', 'бронир'],
            reply: () => ({
                text: 'Могу оформить заявку прямо в чате за минуту: спрошу имя, контакт, пару слов о запросе — и передам её специалисту.',
                actions: [{ label: 'Оформить заявку', action: 'signup', primary: true }],
                suggest: ['Сколько стоит?', 'Как проходит?', 'Подобрать формат']
            })
        },
        {
            id: 'human', weight: 8,
            phrases: ['позовите человека', 'живой человек', 'оператор', 'связаться с человеком', 'мне нужен человек'],
            reply: () => ({
                text: 'Специалист отвечает лично: напишите в Telegram или WhatsApp, либо оформите заявку — она придёт напрямую специалисту.',
                actions: [
                    { label: 'Оформить заявку', action: 'signup', primary: true },
                    ...leadActionsForContact()
                ],
                suggest: ['Записаться', 'Сколько стоит?']
            })
        },
        {
            id: 'price', weight: 8,
            phrases: ['сколько стоит', 'стоимость', 'цена', 'цены', 'цену', 'прайс', 'тариф', 'почем', 'сколько по деньгам'],
            words: ['цен', 'стоимост', 'стоит', 'тариф', 'прайс', 'рубл', 'оплат', 'дорог', 'бюджет'],
            reply: () => ({
                text: 'Стоимость консультаций обсуждается индивидуально — зависит от запроса и формата. Оформлю заявку прямо в чате: специалист уточнит пару деталей и назовёт стоимость под вашу ситуацию.',
                actions: [{ label: 'Узнать стоимость', action: 'signup', primary: true, prefill: prefillFor('price') }],
                suggest: ['Сколько встреч?', 'Как проходит?', 'Записаться']
            })
        },
        {
            id: 'duration', weight: 8,
            phrases: ['сколько встреч', 'сколько занятий', 'сколько сессий', 'как долго', 'сколько по времени', 'сколько нужно', 'сколько консультаций', 'длительность'],
            words: ['длительн', 'долго', 'встреч', 'занят', 'сесси'],
            reply: (d) => {
                state.lastTopic = 'duration';
                const faq = faqFind(d, /сколько/);
                return {
                    text: faq ? faq.a : 'Обычно 2–3 встречи для диагностики и стратегии; для подростков с выбором вуза — 4–6 встреч с сопровождением; для взрослых по карьере — индивидуально.',
                    actions: [{ label: 'Обсудить мой случай', action: 'signup', primary: true, prefill: prefillFor('duration') }],
                    suggest: ['Как проходит?', 'Стоимость', 'Записаться']
                };
            }
        },
        {
            id: 'contacts', weight: 8,
            phrases: ['контакты', 'телефон', 'почта', 'email', 'электронная почта', 'телеграм', 'telegram', 'whatsapp', 'ватсап', 'написать вам', 'как с вами связаться'],
            words: ['контакт', 'почт', 'email', 'телеграм', 'telegram', 'ватсап', 'whatsapp', 'номер', 'позвон'],
            reply: (d) => {
                const c = siteContacts();
                const parts = [];
                if (c.email) parts.push(`e-mail <strong>${escapeHtml(c.email)}</strong>`);
                if (c.telegram) parts.push('Telegram');
                if (c.whatsapp) parts.push('WhatsApp');
                return {
                    text: `${parts.length ? 'Связаться можно так: ' + parts.join(', ') + '.' : 'Удобнее всего оставить заявку — специалист свяжется с вами.'} Или оформлю заявку прямо здесь.`,
                    actions: [
                        { label: 'Оформить заявку', action: 'signup', primary: true },
                        ...leadActionsForContact()
                    ],
                    suggest: ['Записаться', 'Стоимость']
                };
            }
        },
        {
            id: 'docs', weight: 8,
            phrases: ['документы', 'политика', 'соглашение', 'оферта', 'реквизиты', 'cookie', 'куки', 'персональные данные', 'юридические', 'конфиденциальность'],
            words: ['документ', 'политик', 'соглашен', 'оферт', 'реквизит', 'конфиденц', 'cookie', 'куки', 'юрид', 'лиценз'],
            reply: () => ({
                text: 'Все документы — на странице «Документы»: политика обработки персональных данных, согласие на обработку данных и на публикацию отзыва, пользовательское соглашение, договор-оферта, политика cookie и реквизиты.',
                actions: [{ label: 'Открыть документы', href: 'documents.html' }],
                suggest: ['Реквизиты', 'Политика', 'Записаться']
            })
        },
        {
            id: 'review_leave', weight: 9,
            phrases: ['оставить отзыв', 'хочу отзыв', 'написать отзыв', 'оставить отзыв о'],
            reply: () => ({
                text: 'Отзыв можно оставить на странице «Отзывы» — он появится после модерации и согласования с вами. Спасибо, что хотите поделиться!',
                actions: [{ label: 'Оставить отзыв', href: 'reviews.html#contact' }],
                suggest: ['Отзывы', 'Записаться']
            })
        },
        {
            id: 'reviews', weight: 7,
            phrases: ['отзывы', 'мнения', 'рекомендации', 'рейтинг'],
            words: ['отзыв', 'мнен', 'рекоменд', 'рейтинг'],
            reply: () => ({
                text: 'Раздел «Отзывы» — там можно почитать истории клиентов и оставить свой отзыв (публикуется только с согласия автора).',
                actions: [
                    { label: 'Открыть отзывы', href: 'reviews.html' },
                    { label: 'Оставить отзыв', href: 'reviews.html#contact' }
                ],
                suggest: ['Записаться', 'Журнал']
            })
        },
        {
            id: 'journal', weight: 7,
            phrases: ['журнал', 'статьи', 'блог', 'заметки', 'кейсы', 'почитать'],
            words: ['журнал', 'стать', 'блог', 'заметк', 'кейс', 'почитать'],
            reply: (d) => {
                const items = (d.journalPage && d.journalPage.items || []).slice(0, 3);
                const list = items.map(it => `• ${escapeHtml(it.title)}`).join('<br>');
                return {
                    text: `В разделе «Журнал» — заметки из практики:${list ? '<br>' + list : ' статьи о выборе профессии и поступлении'}. У каждой статьи есть полный текст.`,
                    actions: [{ label: 'Открыть журнал', href: 'journal.html' }],
                    suggest: ['Как выбрать вуз?', 'Точка роста', 'Записаться']
                };
            }
        },
        {
            id: 'exams', weight: 8,
            phrases: ['егэ', 'огэ', 'поступление', 'поступить', 'баллы', 'целевое', 'олимпиада', 'вуз', 'университет', 'колледж', 'спо', 'выбор вуза', 'куда поступать', '9 класс', '10 класс', '11 класс', 'профиль'],
            words: ['егэ', 'огэ', 'балл', 'целев', 'олимпиад', 'экзамен', 'поступ', 'вуз', 'универ', 'колледж', 'спо', 'специальност', 'профил', 'абитуриент'],
            reply: (d) => {
                state.lastTopic = 'exams';
                const s = directionsFind(d, 'архитектура будущего');
                return {
                    text: (s ? `<strong>${escapeHtml(s.title)}.</strong><br>` : '') +
                        'Разбираем интересы и сильные стороны, подбираем направления под баллы ЕГЭ/ОГЭ и строим стратегию поступления: бюджет, целевой набор, олимпиады. Итог — конкретный список вузов или СПО и план действий.',
                    actions: [
                        { label: 'Обсудить поступление', action: 'signup', primary: true, prefill: prefillFor('exams') },
                        { label: 'Подробнее о направлении', href: 'index.html#directions' }
                    ],
                    suggest: ['Как проходит?', 'Сколько встреч?', 'Стоимость', 'Записаться']
                };
            }
        },
        {
            id: 'teen', weight: 7,
            phrases: ['подросток', 'подростка', 'подростку', 'для подростков', 'старшеклассник', 'школьник', 'профориентация подростков'],
            words: ['подрост', 'старшекласс', 'школьник', 'абитуриент'],
            reply: (d) => {
                state.lastTopic = 'teen';
                const s = directionsFind(d, 'архитектура будущего');
                return {
                    text: s
                        ? `<strong>${escapeHtml(s.title)}.</strong><br>${escapeHtml(s.text || '')}${s.result ? '<br><em>' + escapeHtml(s.result) + '</em>' : ''}`
                        : 'Для подростков — глубинная профориентация: определение профиля в школе, выбор профессии, вуза или СПО, организация профпроб.',
                    actions: [
                        { label: 'Записаться на профориентацию', action: 'signup', primary: true, prefill: prefillFor('teen') },
                        { label: 'Подробнее о направлении', href: 'index.html#directions' }
                    ],
                    suggest: ['Как проходит?', 'Сколько встреч?', 'Стоимость', 'Профпробы']
                };
            }
        },
        {
            id: 'adult', weight: 7,
            phrases: ['смена профессии', 'сменить профессию', 'карьерный рост', 'для взрослых', 'выгорание', 'смена карьеры', 'карьерный компас'],
            words: ['взросл', 'выгоран', 'карьер', 'перепрофил', 'кризис', 'устал'],
            reply: (d) => {
                state.lastTopic = 'adult';
                const s = directionsFind(d, 'карьерный компас');
                return {
                    text: s
                        ? `<strong>${escapeHtml(s.title)}.</strong><br>${escapeHtml(s.text || '')}${s.result ? '<br><em>' + escapeHtml(s.result) + '</em>' : ''}`
                        : 'Для взрослых — «Карьерный компас»: аудит опыта, маршрут смены профессии или карьерного роста, работа с выгоранием.',
                    actions: [{ label: 'Обсудить карьеру', action: 'signup', primary: true, prefill: prefillFor('adult') }],
                    suggest: ['Как проходит?', 'Стоимость', 'Записаться']
                };
            }
        },
        {
            id: 'motivation', weight: 8,
            phrases: ['не хочет учиться', 'не хочет заниматься', 'не хочу учиться', 'мотивация', 'учебная мотивация', 'не тянет учеба', 'лень', 'заинтересовать учебой'],
            words: ['мотивац', 'лень', 'уроки', 'заинтересоват'],
            reply: (d) => {
                state.lastTopic = 'kids';
                const dir = directionsFind(d, 'точка роста');
                const svc = (d.services && d.services.items || []).find(it => norm(it.tag).includes('1'));
                return {
                    text: dir
                        ? `<strong>${escapeHtml(dir.title)}.</strong><br>${escapeHtml(dir.text)}${dir.result ? '<br><em>' + escapeHtml(dir.result) + '</em>' : ''}`
                        : (svc ? `<strong>${escapeHtml(svc.title)}.</strong><br>${escapeHtml(svc.text)}` : 'Для детей 1–7 классов — повышение учебной мотивации, для 7–11 лет — «Точка роста».'),
                    actions: [{ label: 'Обсудить мотивацию ребёнка', action: 'signup', primary: true, prefill: prefillFor('kids') }],
                    suggest: ['Точка роста', 'Для детей', 'Как проходит?', 'Записаться']
                };
            }
        },
        {
            id: 'kids', weight: 7,
            phrases: ['для детей', 'ребенок', 'дети', 'младший школьник', '1-7 класс', 'начальная школа', 'дошкольник'],
            words: ['дет', 'ребен', 'младш', 'дошкол'],
            reply: (d) => {
                state.lastTopic = 'kids';
                const dir = directionsFind(d, 'точка роста');
                const svc = (d.services && d.services.items || []).find(it => norm(it.tag).includes('1'));
                return {
                    text: dir
                        ? `<strong>${escapeHtml(dir.title)}.</strong><br>${escapeHtml(dir.text)}${dir.result ? '<br><em>' + escapeHtml(dir.result) + '</em>' : ''}`
                        : (svc ? `<strong>${escapeHtml(svc.title)}.</strong><br>${escapeHtml(svc.text)}` : 'Для детей 1–7 классов — повышение учебной мотивации; для 7–11 лет — «Точка роста»: фундамент здоровой самооценки.'),
                    actions: [{ label: 'Записаться на встречу', action: 'signup', primary: true, prefill: prefillFor('kids') }],
                    suggest: ['Точка роста', 'Как проходит?', 'Стоимость']
                };
            }
        },
        {
            id: 'self', weight: 7,
            phrases: ['точка роста', 'самооценка', 'мастерская я', 'сильные стороны', 'уверенность'],
            words: ['самооценк', 'уверенност', 'идентичност', 'ценност', 'мастерск'],
            reply: (d) => {
                state.lastTopic = 'kids';
                const dir = directionsFind(d, 'точка роста');
                return {
                    text: dir
                        ? `<strong>${escapeHtml(dir.title)}.</strong><br>${escapeHtml(dir.text)}${dir.result ? '<br><em>' + escapeHtml(dir.result) + '</em>' : ''}`
                        : '«Точка роста (мастерская Я)» — работа с детьми и подростками: устойчивая самооценка, сильные стороны, решения из своей сути.',
                    actions: [{ label: 'Обсудить «Точку роста»', action: 'signup', primary: true, prefill: prefillFor('kids') }],
                    suggest: ['Для детей', 'Для подростка', 'Как проходит?', 'Записаться']
                };
            }
        },
        {
            id: 'probes', weight: 7,
            phrases: ['профпробы', 'профпроба', 'проф пробы', 'стажировка', 'попробовать профессию', 'практика профессии'],
            words: ['профпроб', 'стажировк'],
            reply: () => ({
                text: 'Профпробы — лучший способ проверить профессию без долгих лет учёбы. Вместе находим 2–3 реалистичные пробы (разговор с практиком, мини-проект, стажировка) и разбираем результат: что зашло, а что нет.',
                actions: [{ label: 'Подобрать профпробы', action: 'signup', primary: true, prefill: { role: 'parent', message: 'Хочу обсудить профпробы для подростка.' } }],
                suggest: ['Для подростка', 'Как проходит?', 'Сколько встреч?', 'Записаться']
            })
        },
        {
            id: 'student', weight: 7,
            phrases: ['студент', 'студенту', 'учусь в вузе', 'учусь в колледже', 'университет', 'стажировка для студента'],
            words: ['студент'],
            reply: (d) => ({
                text: (d.audience && d.audience.items && d.audience.items[1] ? `Для студентов: ${escapeHtml(d.audience.items[1].text)}` : 'Для студентов — смена направления, поиск стажировки и первые шаги в профессии.') + ' Могу оформить заявку прямо в чате.',
                actions: [{ label: 'Записаться на консультацию', action: 'signup', primary: true, prefill: prefillFor('student') }],
                suggest: ['Как проходит?', 'Стоимость', 'Записаться']
            })
        },
        {
            id: 'directions', weight: 6,
            phrases: ['направления', 'направление', 'услуги', 'услуга', 'чем занимаетесь', 'что предлагаете', 'что у вас есть', 'три направления'],
            words: ['направлен', 'услуг'],
            reply: (d) => {
                const list = (d.directions && d.directions.items || []).map(it => `• <strong>${escapeHtml(it.title)}</strong>`).join('<br>');
                return {
                    text: `Работаю по трём направлениям:<br>${list}<br><br>Подробнее — в разделе «Направления» на главной.`,
                    actions: [
                        { label: 'Открыть направления', href: 'index.html#directions' },
                        { label: 'Подобрать формат', action: 'quiz', primary: true }
                    ],
                    suggest: ['Для детей', 'Для подростка', 'Смена профессии', 'Как проходит?']
                };
            }
        },
        {
            id: 'process', weight: 7,
            phrases: ['как проходит', 'как проходит консультация', 'этапы', 'как вы работаете', 'что входит', 'процесс работы'],
            words: ['процесс', 'этап', 'диагностик', 'стратеги', 'сопровожден', 'проходит'],
            reply: (d) => {
                const steps = (d.process && d.process.steps || []).map(s => `<strong>${escapeHtml(s.num)}. ${escapeHtml(s.title)}</strong> — ${escapeHtml(s.text)}`).join('<br>');
                return {
                    text: `Работа строится так:<br>${steps || 'Диагностика → стратегия → реализация → сопровождение.'}`,
                    suggest: ['Стоимость', 'Сколько встреч?', 'Записаться']
                };
            }
        },
        {
            id: 'online', weight: 6,
            phrases: ['онлайн', 'офлайн', 'дистанционно', 'из другого города'],
            words: ['онлайн', 'офлайн', 'дистанц'],
            reply: () => ({
                text: 'Да, онлайн-формат возможен — это удобно для клиентов из разных городов и не снижает качество работы. Офлайн-встречи — по договорённости.',
                actions: [{ label: 'Записаться', action: 'signup', primary: true, prefill: prefillFor('default') }],
                suggest: ['Как проходит?', 'Записаться']
            })
        },
        {
            id: 'about', weight: 6,
            phrases: ['о себе', 'кто вы', 'об эксперте', 'ваш опыт', 'образование', 'стаж работы'],
            words: ['опыт', 'образован', 'стаж', 'преподав', 'биограф', 'эксперт'],
            reply: (d) => ({
                text: escapeHtml((d.about && d.about.paragraphs || []).join(' ')) + ' Подробнее — в разделе «О себе».',
                actions: [{ label: 'Открыть «О себе»', href: 'about.html' }],
                suggest: ['Как проходит?', 'Отзывы', 'Записаться']
            })
        },
        {
            id: 'result', weight: 6,
            phrases: ['результат', 'гарантии', 'что я получу', 'что получит', 'что получаю'],
            words: ['результат', 'гарант', 'обеща'],
            reply: (d) => ({
                text: escapeHtml(d.result && d.result.text || 'Результат — конкретный список вузов или СПО, профессий и шагов.'),
                actions: [{ label: 'Обсудить задачу', action: 'signup', primary: true, prefill: prefillFor('default') }],
                suggest: ['Как проходит?', 'Стоимость', 'Записаться']
            })
        }
    ];

    const knowledgePool = (d) => {
        const pool = [];
        (d.faq && d.faq.items || []).forEach(f => pool.push({ title: f.q, text: f.a, url: 'index.html#faq', kind: 'FAQ' }));
        (d.directions && d.directions.items || []).forEach(it => pool.push({ title: it.title, text: (it.text || '') + ' ' + (it.result || ''), url: 'index.html#directions', kind: 'Направление' }));
        (d.services && d.services.items || []).forEach(it => pool.push({ title: it.title, text: it.text, url: 'index.html#services', kind: 'Услуга' }));
        (d.journalPage && d.journalPage.items || []).forEach(it => pool.push({ title: it.title, text: it.excerpt + ' ' + (it.body || ''), url: 'journal.html', kind: 'Журнал' }));
        (d.documentsPage && d.documentsPage.docs || []).forEach(it => pool.push({ title: it.title, text: it.subtitle || '', url: 'documents.html', kind: 'Документ' }));
        return pool;
    };

    const searchKnowledge = (rawQuery) => {
        const d = data();
        const normList = [norm(rawQuery)];
        const fixed = fromLayout(norm(rawQuery));
        if (fixed && fixed !== normList[0]) normList.push(fixed);
        const toks = [...new Set(normList.flatMap(q => tokensOf(q).map(t => t.stem)))].filter(w => w.length >= 3);
        if (!toks.length) return null;
        const scored = knowledgePool(d).map(p => {
            const hay = norm(p.title + ' ' + p.text);
            const hayToks = hay.split(' ').map(stem);
            let score = 0;
            toks.forEach(w => {
                if (hayToks.some(h => h === w || h.startsWith(w) || (w.length >= 5 && h.length >= 5 && lev(h, w) <= 1))) score += 1;
                if (norm(p.title).includes(w)) score += 2;
            });
            return { p, score };
        }).filter(x => x.score > 0).sort((a, b) => b.score - a.score);
        if (!scored.length) return null;
        const top = scored[0].p;
        return {
            text: `Возможно, вы про это (${escapeHtml(top.kind)}):<br><strong>${escapeHtml(top.title)}</strong><br>${escapeHtml((top.text || '').slice(0, 380))}`,
            actions: [
                { label: 'Перейти', href: top.url },
                { label: 'Оформить заявку', action: 'signup', prefill: prefillFor(state.lastTopic || 'default') }
            ],
            suggest: ['Подобрать формат', 'Направления', 'Стоимость', 'Записаться']
        };
    };

    const scoreScenario = (sc, nq, toks) => {
        let score = 0;
        (sc.phrases || []).forEach(ph => { if (nq.includes(ph)) score += ph.includes(' ') ? 4 : 2; });
        (sc.words || []).forEach(root => { if (toks.some(tk => wordHit(tk, root))) score += 2; });
        return score;
    };

    const answer = (rawQuery) => {
        const d = data();
        const nq = norm(rawQuery);

        // «Меня зовут ...»
        const nameMatch = String(rawQuery || '').match(/(?:меня зовут|мое имя|моё имя)\s+([А-ЯЁA-Z][а-яёa-z\-]{1,30})/i);
        if (nameMatch) {
            state.userName = nameMatch[1];
            persist();
            return { text: `Приятно познакомиться, ${escapeHtml(state.userName)}! Чем могу помочь?`, suggest: suggestionsDefault };
        }

        // Уточнение по последней теме
        if (/^(подробнее|расскажи|давай подробнее|а еще|еще|что дальше|дальше|и что|почему|можно подробнее|подробней)(\s|$)/.test(nq) && state.lastTopic) {
            const map = { teen: 'teen', exams: 'exams', adult: 'adult', kids: 'motivation', student: 'student' };
            const target = scenarios.find(s => s.id === map[state.lastTopic]);
            if (target) {
                const r = target.reply(d, rawQuery);
                r.suggest = r.suggest || suggestionsDefault;
                return r;
            }
        }

        const cands = [nq];
        const fixed = fromLayout(nq);
        if (fixed && fixed !== nq) cands.push(fixed);

        let best = null;
        for (const cand of cands) {
            const toks = tokensOf(cand);
            for (const sc of scenarios) {
                const sc0 = scoreScenario(sc, cand, toks);
                const total = sc0 > 0 ? sc0 + (sc.weight || 0) * 0.1 : 0;
                if (total > 0 && (!best || total > best.score)) best = { sc, score: total };
            }
        }

        if (best) {
            const r = best.sc.reply(d, rawQuery);
            r.suggest = r.suggest || suggestionsDefault;
            return r;
        }

        const kb = searchKnowledge(rawQuery);
        if (kb) return kb;

        return {
            text: 'Не уверен, что понял вопрос. Уточните — или выберите тему ниже. А можно сразу пройти короткий навигатор или оформить заявку.',
            actions: [
                { label: 'Подобрать формат', action: 'quiz', primary: true },
                { label: 'Оформить заявку', action: 'signup' }
            ],
            suggest: suggestionsDefault
        };
    };

    // =========================================================
    // Отправка сообщений
    // =========================================================
    const isCancel = (s) => /^(отмена|отменить|стоп|назад|отмени)$/.test(norm(s));

    const showBotReply = (r) => {
        addMsg(r.text, 'bot', r.actions || null);
        if (r.suggest) setSuggestions(r.suggest);
    };

    const send = (text) => {
        const clean = String(text || '').trim();
        if (!clean) return;
        if (clean.length < 2) {
            addMsg('Напишите чуть подробнее, пожалуйста.');
            return;
        }
        const now = Date.now();
        const lastUser = [...state.history].reverse().find(m => m.who === 'user');
        if (lastUser && norm(lastUser.text) === norm(clean) && (now - state.lastSendTs) < 2000) return;
        state.lastSendTs = now;

        addMsg(escapeHtml(clean), 'user');
        const typing = showTyping();
        const delay = state.flow || state.quiz ? 260 : 300 + Math.min(650, clean.length * 8);

        setTimeout(() => {
            hideTyping(typing);

            // 1. Активная заявка
            if (state.flow) {
                handleLeadInput(clean);
                persist();
                return;
            }

            // 2. Активный навигатор в чате
            if (state.quiz) {
                handleQuizInput(clean);
                persist();
                return;
            }

            const nq = norm(clean);

            // 3. Быстрые намерения «в одно касание»
            if (/^(записаться|запись|оформить заявку|оставить заявку|хочу записаться|записаться на консультацию)$/.test(nq)) {
                startLead();
                return;
            }
            if (/^(подобрать формат|навигатор|пройти навигатор|выбрать формат)$/.test(nq)) {
                startQuiz();
                return;
            }

            // 4. Просто отправили контакт — предложить оформить заявку
            const contactMatch = clean.match(CONTACT_RE);
            if (contactMatch) {
                const rest = clean.replace(CONTACT_RE, '').trim();
                const words = rest.split(/\s+/).filter(Boolean).length;
                if (words <= 6) {
                    showBotReply({
                        text: `Вижу контакт: <strong>${escapeHtml(contactMatch[0])}</strong>. Оформлю заявку прямо здесь — имя и запрос спрошу по ходу.`,
                        actions: [{ label: 'Оформить заявку', action: 'signup', primary: true, prefill: { contact: contactMatch[0] } }],
                        suggest: suggestionsDefault
                    });
                    persist();
                    return;
                }
            }

            // 5. Обычный ответ помощника
            const r = answer(clean);
            showBotReply(r);
            persist();
        }, delay);
    };

    // =========================================================
    // UI
    // =========================================================
    const hideBadge = () => {
        const b = document.querySelector('.chat-launcher__badge');
        if (b) b.classList.add('is-hidden');
    };

    const hideTeaser = () => {
        const t = document.getElementById('chatTeaser');
        if (t) { t.hidden = true; t.classList.remove('is-visible'); }
        try { sessionStorage.setItem('obraz_chat_teaser_seen', '1'); } catch (e) {}
    };

    const restoreHistory = () => {
        const body = document.getElementById('chatBody');
        if (!body || !state.history.length) return;
        body.innerHTML = '';
        state.history.forEach(m => {
            const el = document.createElement('div');
            el.className = `chat-msg chat-msg--${m.who} is-visible`;
            const time = m.ts ? `<span class="chat-msg__time">${fmtTime(m.ts)}</span>` : '';
            el.innerHTML = `<div class="chat-msg__bubble">${m.text}${actionsHtml(m.actions)}${time}</div>`;
            body.appendChild(el);
        });
        requestAnimationFrame(scrollToBottom);
    };

    const syncUiOnly = () => {
        syncInputMode();
        if (state.flow) {
            const step = state.flow.step || leadNextStep(state.flow);
            if (step === 'name' || step === 'contact') setSuggestions(['Отмена']);
            else if (step === 'topic') setSuggestions(TOPIC_CHIPS.map(c => c.label).concat('Отмена'));
            else if (step === 'format') setSuggestions(FORMAT_CHIPS.map(c => c.label).concat('Отмена'));
            else setSuggestions([]);
        } else if (state.quiz) {
            const q = QUIZ_Q[state.quiz.step];
            setSuggestions(q ? q.opts.map(o => o.l).concat('Отмена') : suggestionsDefault);
        } else {
            setSuggestions(suggestionsDefault);
        }
    };

    const greetingText = () => state.userName
        ? `${greetByTime()}, ${escapeHtml(state.userName)}! Я помощник сайта «Абсолем ПроРост». Подскажу, что подойдёт именно вам, и оформлю заявку прямо здесь. С чего начнём?`
        : `${greetByTime()}! Я помощник сайта «Абсолем ПроРост». Подскажу, что подойдёт именно вам, и оформлю заявку прямо здесь — без перехода на другие страницы. Чем помочь?`;

    const openChat = () => {
        state.open = true;
        hideTeaser();
        const p = document.getElementById('chatPanel');
        p.classList.add('is-open');
        p.setAttribute('aria-hidden', 'false');
        const launcher = document.getElementById('chatLauncher');
        if (launcher) launcher.classList.add('is-hidden');
        hideBadge();
        if (!state.greeted || state.history.length === 0) {
            state.greeted = true;
            setTimeout(() => {
                addMsg(greetingText());
                setSuggestions(suggestionsDefault);
            }, 220);
        } else {
            restoreHistory();
            syncUiOnly();
        }
        syncInputMode();
        setTimeout(() => { const inp = document.getElementById('chatInput'); if (inp) inp.focus(); }, 320);
    };

    const closeChat = () => {
        state.open = false;
        const p = document.getElementById('chatPanel');
        if (!p) return;
        p.classList.remove('is-open');
        p.setAttribute('aria-hidden', 'true');
        const launcher = document.getElementById('chatLauncher');
        if (launcher) launcher.classList.remove('is-hidden');
    };

    const resetChat = () => {
        const body = document.getElementById('chatBody');
        if (body) body.innerHTML = '';
        state.history = [];
        state.flow = null;
        state.quiz = null;
        state.greeted = false;
        state.lastTopic = null;
        state.userName = null;
        clearSaved();
        syncInputMode();
        setTimeout(() => {
            state.greeted = true;
            addMsg('Начнём заново. Чем могу помочь?');
            setSuggestions(suggestionsDefault);
        }, 100);
    };

    const toggleExpand = () => {
        const p = document.getElementById('chatPanel');
        const btn = document.getElementById('chatExpand');
        if (!p || !btn) return;
        const expanded = p.classList.toggle('is-expanded');
        btn.setAttribute('aria-label', expanded ? 'Свернуть' : 'Развернуть');
        btn.setAttribute('title', expanded ? 'Свернуть' : 'Развернуть');
        btn.innerHTML = expanded ? ICON_COLLAPSE : ICON_EXPAND;
        setTimeout(scrollToBottom, 320);
    };

    const updateQuickLinks = () => {
        try {
            const c = siteContacts();
            const tg = document.getElementById('chatTelegram');
            if (tg) {
                if (c.telegram) { tg.href = c.telegram; tg.hidden = false; }
                else { tg.hidden = true; }
            }
        } catch (e) {}
    };

    const handleAction = (action, prefillRaw) => {
        let prefill = null;
        if (prefillRaw) { try { prefill = JSON.parse(prefillRaw); } catch (e) {} }
        if (action === 'signup') { startLead(prefill || {}); return; }
        if (action === 'quiz') { startQuiz(); return; }
        if (action === 'lead-send') { submitLead(); return; }
        if (action === 'lead-cancel') { cancelFlow(); return; }
        if (action === 'lead-edit') {
            if (state.flow) { state.flow.step = 'name'; persist(); flowPrompt(); }
            return;
        }
    };

    const mount = () => {
        if (document.getElementById('chatLauncher')) return;
        const wrap = document.createElement('div');
        wrap.innerHTML = html;
        document.body.appendChild(wrap);
        const launcherNow = document.getElementById('chatLauncher');
        // Показываем сразу (без ожидания requestAnimationFrame: в фоновой вкладке он не срабатывает)
        if (launcherNow) launcherNow.classList.add('is-ready');

        updateQuickLinks();

        document.getElementById('chatLauncher').addEventListener('click', openChat);
        document.getElementById('chatClose').addEventListener('click', closeChat);
        document.getElementById('chatReset').addEventListener('click', resetChat);
        const expandBtn = document.getElementById('chatExpand');
        if (expandBtn) expandBtn.addEventListener('click', toggleExpand);

        const signupBtn = document.getElementById('chatSignup');
        if (signupBtn) signupBtn.addEventListener('click', () => {
            if (state.flow) { flowPrompt(); return; }
            startLead(prefillFor(state.lastTopic && topicMessages[state.lastTopic] ? state.lastTopic : 'default'));
        });
        const quizBtn = document.getElementById('chatQuizBtn');
        if (quizBtn) quizBtn.addEventListener('click', startQuiz);

        const teaser = document.getElementById('chatTeaser');
        if (teaser) teaser.addEventListener('click', openChat);

        document.getElementById('chatForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const input = document.getElementById('chatInput');
            const v = input.value;
            input.value = '';
            send(v);
        });

        document.getElementById('chatSuggest').addEventListener('click', (e) => {
            const b = e.target.closest('[data-suggest]');
            if (b) send(b.dataset.suggest);
        });

        document.getElementById('chatBody').addEventListener('click', (e) => {
            const actEl = e.target.closest('[data-chat-action]');
            if (actEl) {
                e.preventDefault();
                handleAction(actEl.dataset.chatAction, actEl.dataset.prefill);
                return;
            }
            const a = e.target.closest('.chat-msg__action');
            if (!a) return;
            if (a.dataset.prefill && a.tagName === 'A') {
                e.preventDefault();
                let payload = {};
                try { payload = JSON.parse(a.dataset.prefill); } catch (err) {}
                startLead(payload);
                return;
            }
            if (!/^https?:\/\//.test(a.getAttribute('href') || '')) closeChat();
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && state.open) {
                if (document.getElementById('chatPanel').classList.contains('is-expanded')) toggleExpand();
                else closeChat();
            }
        });

        window.addEventListener('obraz:data-changed', updateQuickLinks);

        setTimeout(() => {
            const l = document.getElementById('chatLauncher');
            if (l) l.classList.add('is-ready');
            // Тизер-приглашение на десктопе (один раз за сессию)
            try {
                const seen = sessionStorage.getItem('obraz_chat_teaser_seen');
                const t = document.getElementById('chatTeaser');
                if (t && !seen && !state.open && !state.history.length && matchMedia('(min-width: 769px)').matches) {
                    setTimeout(() => {
                        if (!state.open) { t.hidden = false; requestAnimationFrame(() => t.classList.add('is-visible')); }
                    }, 4200);
                    setTimeout(() => { if (t.classList.contains('is-visible')) hideTeaser(); }, 16000);
                }
            } catch (e) {}
        }, 800);
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
    else mount();
    window.ObrazChat = { open: openChat, close: closeChat, reset: resetChat };
})();
