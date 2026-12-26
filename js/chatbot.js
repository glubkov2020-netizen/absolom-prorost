(function () {
    const STORAGE_KEY = 'obraz_chat_state_v3';

    const loadSaved = () => {
        try {
            const raw = sessionStorage.getItem(STORAGE_KEY);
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
        lastSendTs: 0
    };

    const persist = () => {
        try {
            sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
                greeted: state.greeted,
                lastTopic: state.lastTopic,
                userName: state.userName,
                history: state.history.slice(-40)
            }));
        } catch (e) {}
    };
    const clearSaved = () => { try { sessionStorage.removeItem(STORAGE_KEY); } catch (e) {} };

    const ICON_EXPAND = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14v6h6M20 10V4h-6M14 4l6 6M10 20l-6-6"/></svg>';
    const ICON_COLLAPSE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10V4h6M20 14v6h-6M14 20l6-6M10 4l-6 6"/></svg>';

    const html = `
        <button class="chat-launcher" id="chatLauncher" aria-label="Открыть помощника">
            <span class="chat-launcher__icon" aria-hidden="true">💬</span>
            <span class="chat-launcher__pulse"></span>
            <span class="chat-launcher__badge">1</span>
        </button>
        <div class="chat-panel" id="chatPanel" aria-hidden="true" role="dialog" aria-label="Помощник по сайту">
            <div class="chat-panel__head">
                <div class="chat-panel__avatar">А</div>
                <div class="chat-panel__who">
                    <p class="chat-panel__name">Помощник Абсолем ПроРост</p>
                    <p class="chat-panel__status"><span class="chat-panel__dot"></span>онлайн · отвечает сразу</p>
                </div>
                <button type="button" class="chat-panel__expand" id="chatExpand" aria-label="Развернуть" title="Развернуть">${ICON_EXPAND}</button>
                <button type="button" class="chat-panel__reset" id="chatReset" aria-label="Начать заново" title="Начать заново">↺</button>
                <button type="button" class="chat-panel__close" id="chatClose" aria-label="Закрыть">×</button>
            </div>
            <div class="chat-panel__body" id="chatBody" aria-live="polite"></div>
            <div class="chat-panel__suggest" id="chatSuggest"></div>
            <div class="chat-panel__quick">
                <button type="button" class="chat-quick-btn chat-quick-btn--primary" id="chatSignup">Записаться <span aria-hidden="true">→</span></button>
                <a class="chat-quick-btn" id="chatTelegram" href="#" target="_blank" rel="noopener">Telegram</a>
            </div>
            <form class="chat-panel__form" id="chatForm">
                <input type="text" id="chatInput" class="chat-panel__input" placeholder="Спросите что-нибудь…" autocomplete="off" aria-label="Сообщение" maxlength="300">
                <button type="submit" class="chat-panel__send" aria-label="Отправить">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 5l7 7-7 7"/></svg>
                </button>
            </form>
        </div>
    `;

    const data = () => window.ObrazStore.load();
    const escapeHtml = (s) => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const norm = (s) => String(s || '')
        .toLowerCase()
        .replace(/ё/g, 'е')
        .replace(/умеете/g, 'умеешь')
        .replace(/можете/g, 'можешь')
        .replace(/знаете/g, 'знаешь')
        .replace(/хотите/g, 'хочешь')
        .replace(/делаете/g, 'делаешь')
        .replace(/расскажете/g, 'расскажешь')
        .replace(/подскажете/g, 'подскажешь')
        .replace(/поможете/g, 'поможешь')
        .replace(/[^\wа-я\s]/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const fmtTime = (ts) => {
        try {
            return new Date(ts || Date.now()).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
        } catch (e) { return ''; }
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
    };

    const actionsHtml = (actions) => {
        if (!actions || !actions.length) return '';
        return `<div class="chat-msg__actions">${actions.map(a => {
            const attrs = [];
            if (a.prefill) attrs.push(`data-prefill="${escapeHtml(JSON.stringify(a.prefill))}"`);
            if (/^https?:\/\//.test(a.href || '')) attrs.push('target="_blank" rel="noopener"');
            return `<a href="${escapeHtml(a.href || '#')}" class="chat-msg__action"${attrs.length ? ' ' + attrs.join(' ') : ''}>${escapeHtml(a.label)}</a>`;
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
        el.innerHTML = `<div class="chat-msg__bubble"><span></span><span></span><span></span></div>`;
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

    const suggestionsDefault = ['Что умеете?', 'Подобрать формат', 'Для подростков', 'Смена профессии', 'Сколько встреч?', 'Документы', 'Как записаться?'];

    const topicMessages = {
        teen: 'Хочу обсудить профориентацию подростка: выбор профиля, вуза и подготовку к экзаменам.',
        exams: 'Хочу обсудить стратегию поступления: подбор вузов, баллы ЕГЭ/ОГЭ, бюджет или целевой набор.',
        adult: 'Хочу обсудить смену профессии или карьерный рост.',
        kids: 'Хочу обсудить занятия для ребёнка: уверенность, интересы и учебная мотивация.',
        price: 'Хочу узнать стоимость консультации и подходящий формат.',
        duration: 'Хочу понять, сколько встреч понадобится в моей ситуации.',
        default: 'Хочу записаться на консультацию.'
    };

    const topicRoles = { teen: 'parent', exams: 'parent', kids: 'parent', adult: 'adult', price: 'parent', duration: 'parent' };

    const prefillFor = (topic, extra) => Object.assign({
        role: topicRoles[topic] || undefined,
        message: topicMessages[topic] || topicMessages.default
    }, extra || {});

    const goToForm = (payload) => {
        closeChat();
        setTimeout(() => {
            if (window.ObrazPrefill) {
                window.ObrazPrefill(payload);
            } else {
                try { sessionStorage.setItem('obraz_prefill', JSON.stringify(payload)); } catch (e) {}
                location.href = 'index.html#contact';
            }
        }, 180);
    };

    const scenarios = [
        {
            id: 'greet', weight: 10,
            match: (q) => /(^|\s)(привет|здравствуй|здравствуйте|добрый день|добрый вечер|доброе утро|доброй ночи|хай|приветствую|hi|hello)(\s|$)/.test(q),
            reply: () => ({
                text: `${greetByTime()}! Я помощник по сайту «Абсолем ПроРост». Расскажу про направления, услуги, документы и помогу записаться. С чего начнём?`,
                suggest: suggestionsDefault
            })
        },
        {
            id: 'thanks', weight: 9,
            match: (q) => /(^|\s)(спасибо|благодарю|класс|круто|супер|отлично|спс|пасиб|thanks)(\s|$)/.test(q),
            reply: () => ({ text: 'Рад помочь! Если что-то ещё — спрашивайте. Можно сразу оставить заявку — форма откроется с подставленным запросом.', suggest: ['Как записаться?', 'Документы', 'Отзывы'] })
        },
        {
            id: 'capabilities', weight: 9,
            match: (q) => /(что умеешь|что можешь|чем помочь|что знаешь|возможности|функции|help|умеешь делать|можешь делать)/.test(q),
            reply: () => ({
                text: 'Могу подсказать:<br>• направления и услуги<br>• форматы и как проходит работа<br>• стоимость и длительность<br>• про детей, подростков и взрослых<br>• документы, реквизиты, отзывы, журнал<br>• как записаться и подобрать формат',
                suggest: ['Подобрать формат', 'Направления', 'Услуги', 'Как проходит?', 'Сколько встреч?', 'Как записаться?']
            })
        },
        {
            id: 'navigator', weight: 9,
            match: (q) => /(навигатор|подобрать формат|подобрать направлен|не знаю с чего|не могу определиться|запутался|что выбрать|какой формат|не понимаю что делать|куда идти)/.test(q),
            reply: () => ({
                text: 'Чтобы быстро сориентироваться, пройдите короткий <strong>навигатор</strong> на главной: 3 вопроса — и он подскажет подходящее направление и следующий шаг. А после можно сразу оставить заявку.',
                actions: [
                    { label: 'Открыть навигатор', href: 'index.html#quiz' },
                    { label: 'Записаться', href: 'index.html#contact', prefill: prefillFor('default') }
                ],
                suggest: ['Для подростков', 'Смена профессии', 'Сколько встреч?', 'Сколько стоит?']
            })
        },
        {
            id: 'search', weight: 6,
            match: (q) => /(поиск|найти|искать|search|где найти)/.test(q),
            reply: () => ({
                text: 'Откройте поиск по сайту: нажмите <strong>⌘K</strong> (или Ctrl+K) на клавиатуре, либо на мобильном — иконку «Поиск» в нижней панели.',
                suggest: ['Направления', 'Журнал', 'Документы']
            })
        },
        {
            id: 'price', weight: 7,
            match: (q) => /(цена|цены|цену|стоимость|стоит|стоят|тариф|прайс|оплат|рубл|руб|деньг|дорого|бюджет|почем|скока|сколько стоит|price|cost)/.test(q),
            reply: (d) => ({
                text: 'Стоимость консультаций обсуждается индивидуально — зависит от запроса и формата. Оставьте заявку или напишите в Telegram: я задам пару уточняющих вопросов и назову стоимость под вашу ситуацию.',
                actions: [
                    { label: 'Обсудить стоимость', href: 'index.html#contact', prefill: prefillFor('price') },
                    { label: 'Написать в Telegram', href: d.site.telegram }
                ],
                suggest: ['Сколько встреч?', 'Как проходит?', 'Как записаться?']
            })
        },
        {
            id: 'duration', weight: 8,
            match: (q) => /(сколько встреч|сколько занятий|сколько сессий|как долго|сколько по времени|длительн|сколько нужно|сколько консультац)/.test(q),
            reply: (d) => {
                state.lastTopic = 'duration';
                const faq = d.faq.items.find(f => norm(f.q).includes('сколько'));
                return {
                    text: faq ? faq.a : 'Обычно 2–3 встречи для диагностики и стратегии; для подростков с выбором вуза — 4–6 встреч с сопровождением; для взрослых по карьере — индивидуально.',
                    actions: [{ label: 'Обсудить мой случай', href: 'index.html#contact', prefill: prefillFor('duration') }],
                    suggest: ['Как проходит?', 'Сколько стоит?', 'Как записаться?']
                };
            }
        },
        {
            id: 'signup', weight: 9,
            match: (q) => /(запис|заявк|консультац|связаться|хочу начать|оставить|как начать|с чего начать)/.test(q),
            reply: (d) => ({
                text: 'Оставьте заявку — форма откроется с уже подставленным запросом, останется указать имя и контакт. Я свяжусь, чтобы обсудить ситуацию и формат.',
                actions: [
                    { label: 'Заполнить заявку', href: 'index.html#contact', prefill: prefillFor(state.lastTopic || 'default') },
                    { label: 'Написать в Telegram', href: d.site.telegram }
                ],
                suggest: ['Сколько стоит?', 'Как проходит?', 'Документы']
            })
        },
        {
            id: 'contacts', weight: 7,
            match: (q) => /(контакт|почт|email|телеграм|telegram|tg|ватсап|whatsapp|написать|позвон|связь|номер)/.test(q),
            reply: (d) => ({
                text: `Связаться можно так: e-mail <strong>${escapeHtml(d.site.email)}</strong>, Telegram и WhatsApp — кнопки ниже. Или оставьте заявку — я перезвоню/напишу сама.`,
                actions: [
                    { label: 'Оставить заявку', href: 'index.html#contact', prefill: prefillFor(state.lastTopic || 'default') },
                    { label: 'Telegram', href: d.site.telegram },
                    { label: 'WhatsApp', href: d.site.whatsapp }
                ].filter(a => a.href),
                suggest: ['Как записаться?', 'Сколько стоит?']
            })
        },
        {
            id: 'docs', weight: 8,
            match: (q) => /(документ|политик|конфиденц|соглашен|согласие|реквизит|юрид|оферт|лиценз|cookie|куки)/.test(q),
            reply: () => ({
                text: 'Все документы — на странице «Документы»: политика обработки персональных данных, согласие на обработку данных, согласие на публикацию отзыва, пользовательское соглашение, договор-оферта, политика cookie и реквизиты. Открываются прямо на сайте.',
                actions: [{ label: 'Открыть документы', href: 'documents.html' }],
                suggest: ['Реквизиты', 'Политика обработки данных', 'Как записаться?']
            })
        },
        {
            id: 'reviews', weight: 7,
            match: (q) => /(отзыв|мнен|рекоменд|клиент|говорят|рейтинг)/.test(q),
            reply: () => ({
                text: 'На странице «Отзывы» можно оставить свой отзыв — он появится после модерации. Я не публикую отзывы без согласия авторов, поэтому первые истории появляются по мере согласования.',
                actions: [{ label: 'Открыть отзывы', href: 'reviews.html' }],
                suggest: ['Отзывы', 'Как записаться?']
            })
        },
        {
            id: 'journal', weight: 7,
            match: (q) => /(журнал|новост|блог|стать|кейс|заметк|публикац)/.test(q),
            reply: () => ({
                text: 'В разделе «Журнал» — заметки из практики: как выбрать вуз без давления, что такое «Точка роста» и как решиться на смену профессии. У каждой статьи есть полный текст.',
                actions: [{ label: 'Открыть журнал', href: 'journal.html' }],
                suggest: ['Журнал', 'Для подростков', 'Смена профессии']
            })
        },
        {
            id: 'exams', weight: 8,
            match: (q) => /(егэ|огэ|балл|целев|олимпиад|экзамен|поступить|поступлен|вуз|универ|колледж|спо|специальност|приоритет|профиль)/.test(q),
            reply: (d) => {
                state.lastTopic = 'exams';
                const s = d.directions.items.find(it => norm(it.title).includes('архитектура будущего'));
                return {
                    text: (s ? `<strong>${escapeHtml(s.title)}.</strong><br>` : '') +
                        'Разбираем интересы и сильные стороны, подбираем направления под баллы ЕГЭ/ОГЭ и строим стратегию поступления: бюджет, целевой набор, олимпиады. Итог — конкретный список вузов или СПО и план действий.',
                    actions: [
                        { label: 'Обсудить поступление', href: 'index.html#contact', prefill: prefillFor('exams') },
                        { label: 'Подробнее о направлении', href: 'index.html#directions' }
                    ],
                    suggest: ['Как проходит?', 'Сколько встреч?', 'Сколько стоит?', 'Как записаться?']
                };
            }
        },
        {
            id: 'teen', weight: 7,
            match: (q) => /(подрост|9 класс|10 класс|11 класс|школьник|старшекласс|выбор вуза|куда поступать|абитуриент)/.test(q),
            reply: (d) => {
                state.lastTopic = 'teen';
                const s = d.directions.items.find(it => norm(it.title).includes('архитектура будущего'))
                    || d.services.items.find(it => norm(it.tag).includes('подрост') || norm(it.title).includes('профориентац'));
                return {
                    text: s
                        ? `<strong>${escapeHtml(s.title)}.</strong><br>${escapeHtml(s.text || '')}${s.result ? '<br><em>' + escapeHtml(s.result) + '</em>' : ''}`
                        : 'Для подростков — глубинная профориентация: определение профиля в школе, выбор профессии, вуза или СПО, организация профпроб.',
                    actions: [{ label: 'Записаться на профориентацию', href: 'index.html#contact', prefill: prefillFor('teen') }],
                    suggest: ['Как проходит?', 'Сколько встреч?', 'Сколько стоит?', 'Как записаться?']
                };
            }
        },
        {
            id: 'adult', weight: 7,
            match: (q) => /(взросл|выгоран|смен карьер|карьер|перепрофил|сменить профессию|кризис|устал|junior|middle|senior|карьерный рост)/.test(q),
            reply: (d) => {
                state.lastTopic = 'adult';
                const s = d.directions.items.find(it => norm(it.title).includes('карьерный компас'))
                    || d.services.items.find(it => norm(it.tag).includes('взросл'));
                return {
                    text: s
                        ? `<strong>${escapeHtml(s.title)}.</strong><br>${escapeHtml(s.text || '')}${s.result ? '<br><em>' + escapeHtml(s.result) + '</em>' : ''}`
                        : 'Для взрослых — «Карьерный компас»: аудит опыта, маршрут смены профессии или карьерного роста, работа с выгоранием.',
                    actions: [{ label: 'Обсудить карьеру', href: 'index.html#contact', prefill: prefillFor('adult') }],
                    suggest: ['Как проходит?', 'Сколько стоит?', 'Как записаться?']
                };
            }
        },
        {
            id: 'motivation', weight: 8,
            match: (q) => /(не хочет учиться|не хочет заниматься|не хочу учиться|лень|мотивац|школ|не тянет уч|уроки|заинтересовать)/.test(q),
            reply: (d) => {
                state.lastTopic = 'kids';
                const dir = d.directions.items.find(it => norm(it.title).includes('точка роста'));
                const svc = d.services.items.find(it => norm(it.tag).includes('1'));
                return {
                    text: dir
                        ? `<strong>${escapeHtml(dir.title)}.</strong><br>${escapeHtml(dir.text)}${dir.result ? '<br><em>' + escapeHtml(dir.result) + '</em>' : ''}`
                        : (svc ? `<strong>${escapeHtml(svc.title)}.</strong><br>${escapeHtml(svc.text)}` : 'Для детей 1–7 классов — повышение учебной мотивации, для 7–11 лет — «Точка роста».'),
                    actions: [{ label: 'Обсудить мотивацию ребёнка', href: 'index.html#contact', prefill: prefillFor('kids') }],
                    suggest: ['1–7 классы', 'Точка роста', 'Как проходит?', 'Как записаться?']
                };
            }
        },
        {
            id: 'kids', weight: 7,
            match: (q) => /(дети|ребенок|ребён|младш|1 7|1-7|начальная школа)/.test(q),
            reply: (d) => {
                state.lastTopic = 'kids';
                const dir = d.directions.items.find(it => norm(it.title).includes('точка роста'));
                const svc = d.services.items.find(it => norm(it.tag).includes('1'));
                return {
                    text: dir
                        ? `<strong>${escapeHtml(dir.title)}.</strong><br>${escapeHtml(dir.text)}${dir.result ? '<br><em>' + escapeHtml(dir.result) + '</em>' : ''}`
                        : (svc ? `<strong>${escapeHtml(svc.title)}.</strong><br>${escapeHtml(svc.text)}` : 'Для детей 1–7 классов — повышение учебной мотивации; для 7–11 лет — «Точка роста»: фундамент здоровой самооценки.'),
                    actions: [{ label: 'Записаться на встречу', href: 'index.html#contact', prefill: prefillFor('kids') }],
                    suggest: ['1–7 классы', 'Точка роста', 'Как проходит?', 'Как записаться?']
                };
            }
        },
        {
            id: 'self', weight: 6,
            match: (q) => /(точка роста|самооценк|идентичн|уверенност|сильные стороны|ценност|мастерская)/.test(q),
            reply: (d) => {
                state.lastTopic = 'kids';
                const dir = d.directions.items.find(it => norm(it.title).includes('точка роста'));
                return {
                    text: dir
                        ? `<strong>${escapeHtml(dir.title)}.</strong><br>${escapeHtml(dir.text)}${dir.result ? '<br><em>' + escapeHtml(dir.result) + '</em>' : ''}`
                        : '«Точка роста (мастерская Я)» — работа с детьми и подростками: устойчивая самооценка, сильные стороны, решения из своей сути.',
                    actions: [{ label: 'Обсудить «Точку роста»', href: 'index.html#contact', prefill: prefillFor('kids') }],
                    suggest: ['Для детей', 'Для подростков', 'Как проходит?']
                };
            }
        },
        {
            id: 'probes', weight: 7,
            match: (q) => /(профпроб|проф проб|проба|попробовать|стажировк|практик)/.test(q),
            reply: () => ({
                text: 'Профпробы — лучший способ проверить профессию без долгих лет учёбы. Вместе находим 2–3 реалистичные пробы (разговор с практиком, мини-проект, стажировка) и разбираем результат: что зашло, а что нет.',
                actions: [{ label: 'Подобрать профпробы', href: 'index.html#contact', prefill: { role: 'parent', message: 'Хочу обсудить профпробы для подростка.' } }],
                suggest: ['Для подростков', 'Как проходит?', 'Сколько встреч?', 'Как записаться?']
            })
        },
        {
            id: 'directions', weight: 6,
            match: (q) => /(направлен|формат|услуг|чем занима|что предлага|что делаете|что у вас|архитектура будущего|карьерный компас)/.test(q),
            reply: (d) => {
                const list = d.directions.items.map(it => `• <strong>${escapeHtml(it.title)}</strong>`).join('<br>');
                return {
                    text: `Работаю по трём направлениям:<br>${list}<br><br>Подробнее — в разделе «Направления» на главной.`,
                    actions: [{ label: 'Открыть направления', href: 'index.html#directions' }],
                    suggest: ['Для детей', 'Для подростков', 'Смена профессии', 'Как проходит?']
                };
            }
        },
        {
            id: 'process', weight: 7,
            match: (q) => /(как проходит|процесс|этап|шаг|как работа|что будет|что входит|диагностик|стратеги|сопровожден)/.test(q),
            reply: (d) => {
                const steps = d.process.steps.map(s => `<strong>${escapeHtml(s.num)}. ${escapeHtml(s.title)}</strong> — ${escapeHtml(s.text)}`).join('<br>');
                return {
                    text: `Работа строится так:<br>${steps}`,
                    suggest: ['Сколько стоит?', 'Сколько встреч?', 'Как записаться?']
                };
            }
        },
        {
            id: 'online', weight: 6,
            match: (q) => /(онлайн|офлайн|город|дистанц)/.test(q),
            reply: () => ({
                text: 'Да, онлайн-формат возможен — это удобно для клиентов из разных городов и не снижает качество работы. Офлайн-встречи — по договорённости.',
                actions: [{ label: 'Записаться', href: 'index.html#contact', prefill: prefillFor('default') }],
                suggest: ['Как проходит?', 'Как записаться?']
            })
        },
        {
            id: 'about', weight: 6,
            match: (q) => /(о себе|кто вы|опыт|образован|стаж|преподав|фото|биограф|об эксперте)/.test(q),
            reply: (d) => ({
                text: escapeHtml(d.about.paragraphs.join(' ')) + ' Подробнее — в разделе «О себе».',
                actions: [{ label: 'Открыть «О себе»', href: 'about.html' }],
                suggest: ['Как проходит?', 'Отзывы']
            })
        },
        {
            id: 'result', weight: 6,
            match: (q) => /(результат|гарант|что получа|обеща)/.test(q),
            reply: (d) => ({
                text: escapeHtml(d.result.text),
                actions: [{ label: 'Обсудить задачу', href: 'index.html#contact', prefill: prefillFor('default') }],
                suggest: ['Как проходит?', 'Сколько стоит?', 'Как записаться?']
            })
        },
        {
            id: 'name', weight: 5,
            match: (q) => /(меня зовут|мое имя|моё имя)/.test(q),
            reply: (d, raw) => {
                const m = String(raw).match(/(?:меня зовут|мое имя|моё имя)\s+([А-ЯЁA-Z][а-яёa-z\-]+)/);
                if (m) {
                    state.userName = m[1];
                    persist();
                    return {
                        text: `Приятно познакомиться, ${escapeHtml(state.userName)}! Чем могу помочь?`,
                        suggest: suggestionsDefault
                    };
                }
                return { text: 'Приятно познакомиться! Чем могу помочь?', suggest: suggestionsDefault };
            }
        }
    ];

    const answer = (rawQuery) => {
        const d = data();
        const q = norm(rawQuery);
        if (!q) return { text: 'Напишите вопрос — подскажу по сайту.', suggest: suggestionsDefault };

        // Уточнение по последней теме
        if (/^(подробнее|расскажи|давай|а еще|еще|что дальше|и что|а для|подскажи)/.test(q) && state.lastTopic) {
            const topicMap = { teen: 'teen', exams: 'exams', adult: 'adult', kids: 'motivation' };
            const targetId = topicMap[state.lastTopic];
            const target = scenarios.find(s => s.id === targetId);
            if (target) {
                const r = target.reply(d, rawQuery);
                r.suggest = r.suggest || suggestionsDefault;
                return r;
            }
        }

        const hits = scenarios
            .map(s => ({ s, w: s.match(q, rawQuery) ? s.weight : 0 }))
            .filter(x => x.w > 0)
            .sort((a, b) => b.w - a.w);

        if (hits.length) {
            const r = hits[0].s.reply(d, rawQuery);
            r.suggest = r.suggest || suggestionsDefault;
            return r;
        }

        const qWords = q.split(' ').filter(w => w.length >= 4);
        const pool = [];
        d.faq.items.forEach(f => pool.push({ title: f.q, text: f.a, url: 'index.html#faq', kind: 'FAQ' }));
        d.directions.items.forEach(it => pool.push({ title: it.title, text: it.text + ' ' + it.result, url: 'index.html#directions', kind: 'Направление' }));
        d.services.items.forEach(it => pool.push({ title: it.title, text: it.text, url: 'index.html#services', kind: 'Услуга' }));
        d.journalPage.items.forEach(it => pool.push({ title: it.title, text: it.excerpt + ' ' + (it.body || ''), url: 'journal.html', kind: 'Журнал' }));

        const scored = pool.map(p => {
            const hay = norm(p.title + ' ' + p.text);
            let score = 0;
            qWords.forEach(w => { if (hay.includes(w)) score += 1; });
            if (norm(p.title).includes(q)) score += 3;
            return { p, score };
        }).filter(x => x.score > 0).sort((a, b) => b.score - a.score);

        if (scored.length) {
            const top = scored[0].p;
            return {
                text: `Возможно, вы про это (${escapeHtml(top.kind)}):<br><strong>${escapeHtml(top.title)}</strong><br>${escapeHtml((top.text || '').slice(0, 400))}`,
                actions: [
                    { label: 'Перейти', href: top.url },
                    { label: 'Оставить заявку', href: 'index.html#contact', prefill: prefillFor(state.lastTopic || 'default') }
                ],
                suggest: ['Подобрать формат', 'Направления', 'Услуги', 'Сколько стоит?', 'Как записаться?']
            };
        }

        return {
            text: 'Не уверен, что понял вопрос. Уточните — или выберите тему ниже, а можно сразу пройти короткий навигатор на главной.',
            actions: [{ label: 'Открыть навигатор', href: 'index.html#quiz' }],
            suggest: suggestionsDefault
        };
    };

    const CONTACT_RE = /(?:\+?\d[\d\s\-()]{8,}\d)|(?:[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})|(?:@[a-zA-Z0-9_]{4,})/;

    const send = (text) => {
        const clean = String(text || '').trim();
        if (!clean) return;
        if (clean.length < 2) { addMsg('Напишите чуть подробнее, пожалуйста.'); return; }

        const now = Date.now();
        const lastUser = [...state.history].reverse().find(m => m.who === 'user');
        if (lastUser && norm(lastUser.text) === norm(clean) && (now - state.lastSendTs) < 2000) return;
        state.lastSendTs = now;

        addMsg(escapeHtml(clean), 'user');
        const typing = showTyping();
        const delay = 320 + Math.min(700, clean.length * 10);
        setTimeout(() => {
            hideTyping(typing);

            const contactMatch = clean.match(CONTACT_RE);
            const rest = contactMatch ? clean.replace(CONTACT_RE, '').trim() : clean;
            const looksLikeContact = contactMatch && (
                rest.split(/\s+/).filter(Boolean).length <= 6 ||
                /(запиш|свяж|перезвон|мой|моя|моё|вот|номер|почта|email|телефон|telegram|телеграм|ватсап|whatsapp)/i.test(clean)
            );

            let r;
            if (looksLikeContact) {
                r = {
                    text: `Спасибо! Вижу контакт: <strong>${escapeHtml(contactMatch[0])}</strong>. Чтобы заявка точно попала ко мне, нажмите «Оставить заявку» — форма откроется с уже подставленным контактом.`,
                    actions: [{
                        label: 'Оставить заявку',
                        href: 'index.html#contact',
                        prefill: prefillFor(state.lastTopic || 'default', { contact: contactMatch[0] })
                    }],
                    suggest: ['Сколько стоит?', 'Как проходит?', 'Документы']
                };
            } else {
                r = answer(clean);
            }

            addMsg(r.text, 'bot', r.actions);
            setSuggestions(r.suggest || suggestionsDefault);
            persist();
        }, delay);
    };

    const hideBadge = () => {
        const b = document.querySelector('.chat-launcher__badge');
        if (b) b.classList.add('is-hidden');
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

    const openChat = () => {
        state.open = true;
        const p = document.getElementById('chatPanel');
        p.classList.add('is-open');
        p.setAttribute('aria-hidden', 'false');
        document.getElementById('chatLauncher').classList.add('is-hidden');
        hideBadge();
        if (!state.greeted || state.history.length === 0) {
            state.greeted = true;
            setTimeout(() => {
                const greeting = state.userName
                    ? `${greetByTime()}, ${state.userName}! Расскажу про направления, услуги, документы и помогу записаться. С чего начнём?`
                    : `${greetByTime()}! Я помощник сайта «Абсолем ПроРост». Расскажу про направления, услуги, документы и помогу записаться. С чего начнём?`;
                addMsg(greeting);
                setSuggestions(suggestionsDefault);
            }, 250);
        } else {
            restoreHistory();
            setSuggestions(suggestionsDefault);
        }
        setTimeout(() => document.getElementById('chatInput').focus(), 320);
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
        state.greeted = false;
        state.lastTopic = null;
        state.userName = null;
        clearSaved();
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
            const d = data();
            const tg = document.getElementById('chatTelegram');
            if (tg) {
                if (d.site && d.site.telegram) {
                    tg.href = d.site.telegram;
                    tg.hidden = false;
                } else {
                    tg.hidden = true;
                }
            }
        } catch (e) {}
    };

    const mount = () => {
        if (document.getElementById('chatLauncher')) return;
        const wrap = document.createElement('div');
        wrap.innerHTML = html;
        document.body.appendChild(wrap);

        updateQuickLinks();

        document.getElementById('chatLauncher').addEventListener('click', openChat);
        document.getElementById('chatClose').addEventListener('click', closeChat);
        document.getElementById('chatReset').addEventListener('click', resetChat);
        const expandBtn = document.getElementById('chatExpand');
        if (expandBtn) expandBtn.addEventListener('click', toggleExpand);

        const signupBtn = document.getElementById('chatSignup');
        if (signupBtn) signupBtn.addEventListener('click', () => {
            const topic = state.lastTopic || 'default';
            goToForm(prefillFor(topic));
        });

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
            const a = e.target.closest('.chat-msg__action');
            if (!a) return;
            if (a.dataset.prefill) {
                e.preventDefault();
                let payload = {};
                try { payload = JSON.parse(a.dataset.prefill); } catch (err) {}
                goToForm(payload);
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
        }, 800);
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
    else mount();
    window.ObrazChat = { open: openChat, close: closeChat, reset: resetChat };
})();
