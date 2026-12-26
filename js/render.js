(function () {
    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const set = (sel, value, asHtml = false) => {
        const el = $(sel);
        if (!el) return;
        if (asHtml) el.innerHTML = value;
        else el.textContent = value;
    };

    // ===== SVG-иконки для карточек =====
    const ICON = {
        spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/></svg>',
        teen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10L12 5 2 10l10 5 10-5z"/><path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/><path d="M22 10v6"/></svg>',
        adult: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/></svg>',
        list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/></svg>',
        route: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h4a3 3 0 0 0 3-3v-4a3 3 0 0 0-3-3H9a3 3 0 0 1-3-3V5"/></svg>',
        fire: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c1 3.5 4 5 4 9a4 4 0 0 1-8 0c0-1.5.6-2.5 1.3-3.3C9.8 10.4 12 8 12 3z"/><path d="M12 21a6 6 0 0 0 6-6"/></svg>',
        chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0z"/><path d="M8 21l4-4"/></svg>'
    };
    const audienceIcons = ['spark', 'teen', 'adult'];
    const guaranteeIcons = ['list', 'route', 'fire'];
    const serviceIcons = ['spark', 'route', 'adult'];

    // ===== ХЭШ ДЛЯ ОТСЕЧЕНИЯ ЛИШНИХ РЕНДЕРОВ =====
    const cheapHash = (d) => {
        try {
            return JSON.stringify([
                d.hero, d.about, d.audience?.items, d.guarantees?.items,
                d.directions, d.services, d.process, d.result, d.faq,
                d.quiz, d.reviewsPage, d.journalPage, d.documentsPage,
                d.aboutPage, d.events, d.parentsPage, d.teensPage, d.contact, d.site, d.marquee, d.seo
            ]);
        } catch (e) { return String(Math.random()); }
    };

    let lastHash = '';

    // ========== ОБЩИЕ БЛОКИ ==========
    const renderHeader = () => {
        $$('.logo__text').forEach(el => { el.innerHTML = 'Абсолем<span>&nbsp;ПроРост</span>'; });
    };

    const renderFooterContacts = (d) => {
        const tg = document.querySelector('.footer-contact-tg');
        const wa = document.querySelector('.footer-contact-wa');
        const em = document.querySelector('.footer-contact-email');
        if (tg && d.site?.telegram) tg.href = d.site.telegram;
        if (wa && d.site?.whatsapp) wa.href = d.site.whatsapp;
        if (em && d.site?.email) { em.href = `mailto:${d.site.email}`; em.textContent = d.site.email; }
    };

    // ===== Адаптивные изображения (WebP-наборы для штатных фото) =====
    const RESPONSIVE_IMAGES = {
        'assets/images/hero-consultant.jpg': {
            widths: [480, 800, 1200], prefix: 'assets/images/hero-consultant', w: 1400, h: 933,
            sizes: '(max-width: 768px) 100vw, min(46vw, 560px)'
        },
        'assets/images/about-workspace.jpg': {
            widths: [480, 800, 1200], prefix: 'assets/images/about-workspace', w: 1200, h: 800,
            sizes: '(max-width: 768px) 100vw, 520px'
        },
        'assets/images/aaa.jpg': {
            widths: [640], prefix: 'assets/images/aaa', w: 640, h: 904,
            sizes: '(max-width: 768px) 100vw, 520px'
        }
    };
    const applyResponsiveImage = (img, src) => {
        if (!img) return;
        const cfg = RESPONSIVE_IMAGES[src];
        if (!cfg) {
            img.removeAttribute('srcset');
            img.removeAttribute('sizes');
            return;
        }
        img.srcset = cfg.widths.map(w => cfg.prefix + '-' + w + '.webp ' + w + 'w').join(', ');
        img.sizes = cfg.sizes;
        img.width = cfg.w;
        img.height = cfg.h;
    };

    // ========== ГЛАВНАЯ ==========
    const renderHero = (d) => {
        if (!$('#hero')) return;
        const h = d.hero || {};
        set('#hero .hero__eyebrow', h.eyebrow || '');
        set('#hero .hero__title', h.title || '', true);
        set('#hero .hero__text', h.text || '');
        const actions = $$('#hero .hero__actions .btn');
        if (actions[0]) actions[0].innerHTML = `${esc(h.primaryBtn || '')} <span class="btn__arrow">→</span>`;
        if (actions[1]) actions[1].textContent = h.secondaryBtn || '';
        const badges = $('#hero .hero__badges');
        if (badges) badges.innerHTML = (h.badges || []).map(b => `<span>${esc(b)}</span>`).join('');
        const photo = $('#hero .hero__photo');
        if (photo && h.photo) { photo.src = h.photo; photo.alt = h.photoAlt || 'Образовательный консультант'; applyResponsiveImage(photo, h.photo); }
        set('#hero .hero__card-label', h.cardLabel || '');
        set('#hero .hero__card-title', h.cardTitle || '');
        set('#hero .hero__card-text', h.cardText || '');

        // Быстрые способы связи под кнопками
        const quick = $('#hero .hero__quick');
        if (quick) {
            const items = [];
            if (d.site?.telegram) items.push(`<a class="hero__quick-link" href="${esc(d.site.telegram)}" target="_blank" rel="noopener">${ICON.chat || ''}Telegram</a>`);
            if (d.site?.whatsapp) items.push(`<a class="hero__quick-link" href="${esc(d.site.whatsapp)}" target="_blank" rel="noopener">WhatsApp</a>`);
            if (d.site?.email) items.push(`<a class="hero__quick-link" href="mailto:${esc(d.site.email)}">${esc(d.site.email)}</a>`);
            quick.innerHTML = items.join('');
        }
        const note = $('#hero .hero__note');
        if (note && d.contact?.note) note.textContent = d.contact.note;
    };

    const renderMarquee = (d) => {
        const track = document.getElementById('marqueeTrack');
        if (!track) return;
        const items = (d.marquee && d.marquee.items) || [];
        if (!items.length) { track.innerHTML = ''; return; }
        const build = () => items.map(t => `<span>${esc(t)}</span>`).join('');
        track.innerHTML = build() + build();
    };

    const renderAbout = (d) => {
        if (!$('#about')) return;
        set('#about .section__eyebrow', d.about?.eyebrow || '');
        set('#about .section__title', d.about?.title || '');
        const text = $('#about .about__text');
        if (text) text.innerHTML = (d.about?.paragraphs || []).map(p => `<p>${esc(p)}</p>`).join('');
        const stats = $('#about .about__stats');
        if (stats) stats.innerHTML = (d.about?.stats || []).map(s => `
            <div class="stat">
                <span class="stat__num">${esc(s.num)}</span>
                <span class="stat__label">${esc(s.label)}</span>
            </div>
        `).join('');
    };

    const renderAudience = (d) => {
        const root = document.querySelector('[data-audience]');
        if (!root) return;
        set('[data-audience] .section__eyebrow', d.audience?.eyebrow || '');
        set('[data-audience] .section__title', d.audience?.title || '');
        const cards = root.querySelector('.cards');
        if (cards) cards.innerHTML = (d.audience?.items || []).map((it, i) => `
            <div class="card reveal ${i ? 'reveal--delay-' + i : ''}">
                <span class="card__icon" aria-hidden="true">${ICON[audienceIcons[i % audienceIcons.length]]}</span>
                <h3 class="card__title">${esc(it.title)}</h3>
                <p class="card__text">${esc(it.text)}</p>
            </div>
        `).join('');
    };

    const renderGuarantees = (d) => {
        const root = document.querySelector('[data-guarantees]');
        if (!root) return;
        set('[data-guarantees] .section__eyebrow', d.guarantees?.eyebrow || '');
        set('[data-guarantees] .section__title', d.guarantees?.title || '');
        const cards = root.querySelector('.cards');
        if (cards) cards.innerHTML = (d.guarantees?.items || []).map((it, i) => `
            <div class="card reveal ${i ? 'reveal--delay-' + i : ''}">
                <span class="card__icon" aria-hidden="true">${ICON[guaranteeIcons[i % guaranteeIcons.length]]}</span>
                <h3 class="card__title">${esc(it.title)}</h3>
                <p class="card__text">${esc(it.text)}</p>
            </div>
        `).join('');
    };

    const renderDirections = (d) => {
        if (!$('#directions')) return;
        set('#directions .section__eyebrow', d.directions?.eyebrow || '');
        set('#directions .section__title', d.directions?.title || '');
        set('#directions .section__sub', d.directions?.sub || '');
        const cards = $('#directions .cards');
        if (cards) cards.innerHTML = (d.directions?.items || []).map((it, i) => `
            <article class="card card--direction reveal ${i ? 'reveal--delay-' + i : ''}">
                <span class="card__step" aria-hidden="true">0${i + 1}</span>
                ${it.for ? `<span class="card__for">${esc(it.for)}</span>` : ''}
                <h3 class="card__title">${esc(it.title)}</h3>
                <p class="card__text">${esc(it.text)}</p>
                <p class="card__result"><span class="card__result-label">Результат</span>${esc(it.result)}</p>
            </article>
        `).join('');
    };

    const renderServices = (d) => {
        if (!$('#services')) return;
        set('#services .section__eyebrow', d.services?.eyebrow || '');
        set('#services .section__title', d.services?.title || '');
        const grid = $('#services .services__grid');
        if (grid) grid.innerHTML = (d.services?.items || []).map((it, i) => `
            <article class="service reveal ${i ? 'reveal--delay-' + i : ''}">
                <div class="service__top">
                    <span class="service__icon" aria-hidden="true">${ICON[serviceIcons[i % serviceIcons.length]]}</span>
                    <span class="service__tag">${esc(it.tag)}</span>
                </div>
                <h3 class="service__title">${esc(it.title)}</h3>
                <p>${esc(it.text)}</p>
            </article>
        `).join('');
    };

    const renderProcess = (d) => {
        if (!$('#process')) return;
        set('#process .section__eyebrow', d.process?.eyebrow || '');
        set('#process .section__title', d.process?.title || '');
        set('#process .section__sub', d.process?.sub || '');
        const steps = $('#process .steps');
        if (steps) steps.innerHTML = (d.process?.steps || []).map((s, i) => `
            <li class="step reveal ${i ? 'reveal--delay-' + i : ''}">
                <span class="step__num">${esc(s.num)}</span>
                <div class="step__body"><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></div>
            </li>
        `).join('');
    };

    const renderResult = (d) => {
        if (!$('.result .result__inner')) return;
        set('.result .result__title', d.result?.title || '');
        set('.result .result__text', d.result?.text || '');
        const btn = $('.result .result__inner .btn');
        if (btn) btn.innerHTML = `${esc(d.result?.btn || '')} <span class="btn__arrow">→</span>`;
    };

    // ========== СОБЫТИЯ И ВЕБИНАРЫ ==========
    const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
    const eventDateParts = (iso) => {
        const dt = new Date(iso);
        if (isNaN(dt.getTime())) return { day: '—', mon: '', time: '', isPast: true };
        return {
            day: String(dt.getDate()).padStart(2, '0'),
            mon: MONTHS_SHORT[dt.getMonth()],
            time: String(dt.getHours()).padStart(2, '0') + ':' + String(dt.getMinutes()).padStart(2, '0'),
            isPast: false
        };
    };
    let eventsTimerId = null;
    const formatCountdown = (ms) => {
        if (ms <= 0) return 'уже идёт';
        const d = Math.floor(ms / 86400000);
        const h = Math.floor((ms % 86400000) / 3600000);
        const m = Math.floor((ms % 3600000) / 60000);
        const s = Math.floor((ms % 60000) / 1000);
        if (d > 0) return d + ' дн ' + h + ' ч ' + m + ' мин';
        if (h > 0) return h + ' ч ' + m + ' мин ' + String(s).padStart(2, '0') + ' с';
        return m + ' мин ' + String(s).padStart(2, '0') + ' с';
    };
    const tickCountdowns = () => {
        const list = document.querySelectorAll('[data-countdown]');
        if (!list.length) {
            if (eventsTimerId) { clearInterval(eventsTimerId); eventsTimerId = null; }
            return;
        }
        const now = Date.now();
        list.forEach(el => {
            const t = new Date(el.getAttribute('data-countdown')).getTime();
            if (!isNaN(t)) el.textContent = formatCountdown(t - now);
        });
    };
    const startCountdowns = () => {
        tickCountdowns();
        if (!eventsTimerId && document.querySelector('[data-countdown]')) {
            eventsTimerId = setInterval(tickCountdowns, 1000);
        }
    };

    const renderEvents = (d) => {
        const root = document.querySelector('[data-events]');
        if (!root) return;
        const ev = d.events || {};
        set('[data-events] .section__eyebrow', ev.eyebrow || '');
        set('[data-events] .section__title', ev.title || '');
        set('[data-events] .section__sub', ev.text || '');
        const list = root.querySelector('.events__list');
        if (!list) return;
        const now = Date.now();
        const items = (ev.items || [])
            .filter(it => it && it.title && (!it.status || it.status === 'published') && it.date && new Date(it.date).getTime() > now - 1800000)
            .sort((a, b) => new Date(a.date) - new Date(b.date));
        if (!items.length) {
            list.innerHTML = `<p class="events__empty reveal is-visible">${esc(ev.emptyText || 'Ближайших событий пока нет.')}</p>`;
            tickCountdowns();
            return;
        }
        list.innerHTML = items.map((it) => {
            const dt = eventDateParts(it.date);
            const meta = [it.format, it.duration, it.price].filter(Boolean);
            return `
                <article class="event-card reveal is-visible">
                    <div class="event-card__date" aria-hidden="true">
                        <span class="event-card__day">${esc(dt.day)}</span>
                        <span class="event-card__mon">${esc(dt.mon)}</span>
                        <span class="event-card__time">${esc(dt.time)}</span>
                    </div>
                    <div class="event-card__body">
                        <h3 class="event-card__title">${esc(it.title)}</h3>
                        ${it.text ? `<p class="event-card__text">${esc(it.text)}</p>` : ''}
                        ${meta.length ? `<div class="event-card__meta">${meta.map(m => `<span>${esc(m)}</span>`).join('')}</div>` : ''}
                        <div class="event-card__foot">
                            <span class="event-card__timer">До начала: <strong data-countdown="${esc(it.date)}">…</strong></span>
                            <button type="button" class="btn btn--primary btn--sm" data-event-signup data-event-title="${esc(it.title)}">${esc(it.ctaLabel || 'Записаться')} <span class="btn__arrow">→</span></button>
                        </div>
                    </div>
                </article>`;
        }).join('');
        startCountdowns();
    };

    const renderReviewsPreview = (d) => {
        const grid = $('.reviews__grid--preview');
        if (!grid) return;
        const items = (d.reviewsPage?.items || []).filter(r => !r.status || r.status === 'published').slice(0, 3);
        grid.innerHTML = items.map((r, i) => `
            <article class="review-card reveal ${i ? 'reveal--delay-' + i : ''}">
                <span class="review-card__quote" aria-hidden="true">“</span>
                <div class="review-card__stars">${'★'.repeat(r.rating || 5)}</div>
                <p class="review-card__text">${esc(r.text)}</p>
                ${r.reply ? `<div class="review-card__reply"><strong>Ответ:</strong> ${esc(r.reply)}</div>` : ''}
                <div class="review-card__author">
                    <div class="review-card__avatar">${esc((r.name || '?').charAt(0))}</div>
                    <div>
                        <div class="review-card__name">${esc(r.name)}</div>
                        <div class="review-card__role">${esc(r.role)}</div>
                    </div>
                </div>
            </article>
        `).join('');
    };

    const renderFaq = (d) => {
        const list = $('#faq .faq__list');
        if (!list) return;
        set('#faq .section__eyebrow', d.faq?.eyebrow || '');
        set('#faq .section__title', d.faq?.title || '');
        list.innerHTML = (d.faq?.items || []).map((item, i) => `
            <div class="faq__item">
                <button type="button" class="faq__question" aria-expanded="false" aria-controls="faq-answer-${i}">
                    <span>${esc(item.q)}</span>
                    <span class="faq__icon" aria-hidden="true"></span>
                </button>
                <div class="faq__answer" id="faq-answer-${i}"><p>${esc(item.a)}</p></div>
            </div>
        `).join('');
        if (window.ObrazAccordion) window.ObrazAccordion.rebind();
    };

    const renderContact = (d) => {
        if (!$('#contact')) return;
        set('#contact .section__eyebrow', d.contact?.eyebrow || '');
        set('#contact .section__title', d.contact?.title || '');
        const cText = $('#contact .contact__text');
        if (cText && d.contact?.text) cText.textContent = d.contact.text;
        const cNote = $('#contact .contact__note');
        if (cNote && d.contact?.note) cNote.textContent = d.contact.note;
        const links = $('#contact .contact__links');
        if (links) {
            const rows = [];
            if (d.site?.telegram) rows.push(`<a class="contact__link" href="${esc(d.site.telegram)}" target="_blank" rel="noopener"><span class="contact__link-badge">TG</span><span class="contact__link-text"><strong>Telegram</strong><small>Написать сообщение</small></span><span class="contact__link-arrow">→</span></a>`);
            if (d.site?.whatsapp) rows.push(`<a class="contact__link" href="${esc(d.site.whatsapp)}" target="_blank" rel="noopener"><span class="contact__link-badge">WA</span><span class="contact__link-text"><strong>WhatsApp</strong><small>Написать сообщение</small></span><span class="contact__link-arrow">→</span></a>`);
            if (d.site?.email) rows.push(`<a class="contact__link" href="mailto:${esc(d.site.email)}"><span class="contact__link-badge">@</span><span class="contact__link-text"><strong>E-mail</strong><small>${esc(d.site.email)}</small></span><span class="contact__link-arrow">→</span></a>`);
            links.innerHTML = rows.join('');
        }
    };

    // ========== СТРАНИЦА "О СЕБЕ" ==========
    const renderAboutPage = (d) => {
        if (!document.body.classList.contains('page-about') && !$('.profile')) return;
        const p = d.aboutPage;
        if (!p) return;
        set('.page-hero__title', p.title || '');
        set('.page-hero__text', p.text || '');
        const headings = $$('.profile__bio h3');
        if (headings[0]) headings[0].textContent = p.bioHeading || '';
        if (headings[1]) headings[1].textContent = p.approachHeading || '';
        const bioP = $$('.profile__bio p');
        if (bioP[0]) bioP[0].textContent = p.bioText || '';
        if (bioP[1]) bioP[1].textContent = p.approachText || '';
        const list = $('.profile__list');
        if (list) list.innerHTML = (p.list || []).map(x => `<li>${esc(x)}</li>`).join('');
        // Values
        set('[data-values] .section__eyebrow', p.valuesEyebrow || '');
        set('[data-values] .section__title', p.valuesTitle || '');
        const valuesGrid = document.querySelector('[data-values] .cards');
        if (valuesGrid) valuesGrid.innerHTML = (p.values || []).map((v, i) => `
            <div class="card reveal ${i ? 'reveal--delay-' + i : ''}">
                <span class="card__icon" aria-hidden="true">${ICON[['adult', 'list', 'route'][i % 3]]}</span>
                <h3 class="card__title">${esc(v.title)}</h3>
                <p class="card__text">${esc(v.text)}</p>
            </div>
        `).join('');
        // Photos
        const photosBox = $('.profile__photos');
        if (photosBox) {
            const list = (p.photos || []).filter(ph => ph && ph.src);
            photosBox.innerHTML = list.map((ph, i) => `
                <div class="profile__photo ${ph.tall ? 'profile__photo--tall' : ''} reveal ${i ? 'reveal--delay-' + i : ''}">
                    <img src="${esc(ph.src)}" alt="${esc(ph.alt || '')}" loading="lazy" decoding="async"${(() => { const c = RESPONSIVE_IMAGES[ph.src]; return c ? ` srcset="${c.widths.map(w => c.prefix + '-' + w + '.webp ' + w + 'w').join(', ')}" sizes="${c.sizes}" width="${c.w}" height="${c.h}"` : ''; })()} onerror="this.onerror=null;this.src='assets/images/aaa.jpg'">
                </div>
            `).join('');
        }
        // Сертификаты и дипломы
        const certSection = document.querySelector('[data-certificates]');
        if (certSection) {
            const certs = (p.certificates || []).filter(c => c && (c.image || c.title));
            certSection.hidden = certs.length === 0;
            if (certs.length) {
                set('[data-certificates] .section__eyebrow', p.certificatesEyebrow || '');
                set('[data-certificates] .section__title', p.certificatesTitle || '');
                set('[data-certificates] .section__sub', p.certificatesText || '');
                const grid = certSection.querySelector('.certificates__grid');
                if (grid) grid.innerHTML = certs.map((c) => `
                    <figure class="certificate reveal is-visible">
                        <button type="button" class="certificate__open" data-cert-open="${esc(c.image || '')}" data-cert-title="${esc(c.title || '')}" aria-label="Открыть: ${esc(c.title || 'сертификат')}">
                            ${c.image ? `<img src="${esc(c.image)}" alt="${esc(c.alt || c.title || 'Сертификат')}" loading="lazy" decoding="async">` : `<span class="certificate__placeholder" aria-hidden="true">${esc((c.title || '?').charAt(0))}</span>`}
                        </button>
                        <figcaption class="certificate__cap">
                            <strong>${esc(c.title || '')}</strong>
                            ${(c.issuer || c.year) ? `<span>${esc([c.issuer, c.year].filter(Boolean).join(' · '))}</span>` : ''}
                        </figcaption>
                    </figure>
                `).join('');
            }
        }
    };

    // ========== ЖУРНАЛ ==========
    const readMinutes = (text) => Math.max(1, Math.round(String(text || '').split(/\s+/).filter(Boolean).length / 180));

    const renderJournalPage = (d) => {
        if (!document.body.classList.contains('page-journal') && !$('.journal__grid')) return;
        const p = d.journalPage;
        if (!p) return;
        set('.page-hero__title', p.title || '');
        set('.page-hero__text', p.text || '');
        const grid = $('.journal__grid');
        if (grid) grid.innerHTML = (p.items || []).map((it, i) => `
            <article class="journal-card reveal ${i ? 'reveal--delay-' + i : ''}">
                ${it.cover
                    ? `<div class="journal-card__cover"><img src="${esc(it.cover)}" alt="" loading="lazy" decoding="async"></div>`
                    : `<div class="journal-card__cover journal-card__cover--auto" aria-hidden="true"><span>${esc(it.date || '')}</span></div>`}
                <div class="journal-card__meta">
                    <span class="journal-card__date">${esc(it.date)}</span>
                    <span class="journal-card__read">${readMinutes(it.body || it.excerpt)} мин чтения</span>
                </div>
                <h3 class="journal-card__title">${esc(it.title)}</h3>
                <p class="journal-card__excerpt">${esc(it.excerpt)}</p>
                <button class="journal-card__more" type="button" data-journal-read="${i}">Читать статью <span aria-hidden="true">→</span></button>
            </article>
        `).join('');
    };

    // ========== ОТЗЫВЫ ==========
    const renderReviewsPage = (d) => {
        if (!document.body.classList.contains('page-reviews') && !$('#reviewsList')) return;
        const p = d.reviewsPage;
        if (!p) return;
        set('.page-hero__title', p.title || '');
        set('.page-hero__text', p.text || '');
        const list = $('#reviewsList') || $('.reviews__grid');
        if (!list) return;
        const items = (p.items || []).filter(it => !it.status || it.status === 'published');
        list.classList.toggle('reviews__grid--empty', items.length === 0);
        if (!items.length) {
            const principles = (p.principles || []).map((pr, i) => `
                <div class="review-principle reveal ${i ? 'reveal--delay-' + i : ''}">
                    <span class="review-principle__num">0${i + 1}</span>
                    <h3>${esc(pr.title)}</h3>
                    <p>${esc(pr.text)}</p>
                </div>
            `).join('');
            list.innerHTML = `
                <div class="reviews__empty reveal">
                    <span class="reviews__empty-mark" aria-hidden="true">“</span>
                    <h2 class="reviews__empty-title">${esc(p.emptyTitle || 'Отзывы скоро появятся')}</h2>
                    <p class="reviews__empty-text">${esc(p.emptyText || '')}</p>
                    <div class="reviews__principles">${principles}</div>
                </div>
            `;
            return;
        }
        list.innerHTML = items.map((it, i) => `
            <article class="review-card reveal ${i ? 'reveal--delay-' + i : ''}">
                <span class="review-card__quote" aria-hidden="true">“</span>
                <div class="review-card__stars">${'★'.repeat(it.rating || 5)}</div>
                <p class="review-card__text">${esc(it.text)}</p>
                ${it.reply ? `<div class="review-card__reply"><strong>Ответ:</strong> ${esc(it.reply)}</div>` : ''}
                <div class="review-card__author">
                    <div class="review-card__avatar">${esc((it.name || '?').charAt(0))}</div>
                    <div>
                        <div class="review-card__name">${esc(it.name)}</div>
                        <div class="review-card__role">${esc(it.role)}</div>
                    </div>
                </div>
            </article>
        `).join('');
    };

    // ========== ДОКУМЕНТЫ ==========
    const renderDocumentsPage = (d) => {
        if (!document.body.classList.contains('page-documents') && !$('.docs__list')) return;
        const p = d.documentsPage;
        if (!p) return;
        set('.page-hero__title', p.title || '');
        set('.page-hero__text', p.text || '');
        const list = $('.docs__list');
        if (list) list.innerHTML = (p.docs || []).map((it, i) => `
            <div class="doc-item reveal ${i ? 'reveal--delay-' + i : ''}">
                <div class="doc-item__icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/></svg>
                </div>
                <div class="doc-item__info">
                    <h3>${esc(it.title)}</h3>
                    <p>${esc(it.subtitle)}</p>
                </div>
                <button class="btn btn--ghost doc-item__btn" data-doc="${esc(it.file)}" data-doc-title="${esc(it.title)}">Открыть <span class="btn__arrow">→</span></button>
            </div>
        `).join('');
        const reqSection = $('[data-requisites]');
        if (reqSection) {
            const reqTitle = reqSection.querySelector('.section__title');
            const reqSub = reqSection.querySelector('.section__sub');
            if (reqTitle) reqTitle.textContent = p.requisitesTitle || '';
            if (reqSub) reqSub.textContent = p.requisitesSub || '';
            const reqGrid = reqSection.querySelector('.cards');
            if (reqGrid) reqGrid.innerHTML = (p.requisites || []).map((r, i) => `
                <div class="card card--info reveal ${i ? 'reveal--delay-' + i : ''}">
                    <span class="card__icon" aria-hidden="true">${ICON[['spark', 'list', 'route'][i % 3]]}</span>
                    <h3 class="card__title">${esc(r.title)}</h3>
                    <p class="card__text">${esc(r.text)}</p>
                </div>
            `).join('');
        }
    };

    // ========== СТРАНИЦЫ «РОДИТЕЛЯМ» И «ПОДРОСТКАМ» ==========
    const SUB_ICONS = ['spark', 'route', 'list', 'adult', 'teen', 'fire'];
    const renderSubPage = (d) => {
        let cfg = null;
        if (document.body.classList.contains('page-parents')) cfg = d.parentsPage;
        else if (document.body.classList.contains('page-teens')) cfg = d.teensPage;
        if (!cfg) return;
        set('.page-hero .section__eyebrow', cfg.eyebrow || '');
        set('.page-hero__title', cfg.title || '');
        set('.page-hero__text', cfg.text || '');
        set('[data-sub-cards-title]', cfg.cardsTitle || '');
        const cards = $('[data-sub-cards]');
        if (cards) cards.innerHTML = (cfg.cards || []).map((it, i) => `
            <article class="card reveal ${i ? 'reveal--delay-' + i : ''}">
                <span class="card__icon" aria-hidden="true">${ICON[SUB_ICONS[i % SUB_ICONS.length]]}</span>
                <h3 class="card__title">${esc(it.title)}</h3>
                <p class="card__text">${esc(it.text)}</p>
            </article>
        `).join('');
        set('[data-sub-list-title]', cfg.listTitle || '');
        const list = $('[data-sub-list]');
        if (list) list.innerHTML = (cfg.list || []).map(x => `<li>${esc(x)}</li>`).join('');
    };

    // ===== Структурированные данные: обновляем из данных сайта =====
    const MONTHS_RU = { 'января': '01', 'февраля': '02', 'марта': '03', 'апреля': '04', 'мая': '05', 'июня': '06', 'июля': '07', 'августа': '08', 'сентября': '09', 'октября': '10', 'ноября': '11', 'декабря': '12' };
    const isoDateRu = (ru) => {
        const m = /(\d{1,2})\s+(\S+)\s+(\d{4})/.exec(String(ru || ''));
        if (!m) return '2026-01-01';
        return m[3] + '-' + (MONTHS_RU[m[2].toLowerCase()] || '01') + '-' + m[1].padStart(2, '0');
    };
    const getLdEl = (id) => {
        let el = document.getElementById(id);
        if (!el) {
            el = document.createElement('script');
            el.type = 'application/ld+json';
            el.id = id;
            document.head.appendChild(el);
        }
        return el;
    };
    const renderJsonLd = (d) => {
        const faqEl = document.getElementById('ld-faq');
        if (faqEl && d.faq && Array.isArray(d.faq.items) && d.faq.items.length) {
            faqEl.textContent = JSON.stringify({
                '@context': 'https://schema.org', '@type': 'FAQPage',
                mainEntity: d.faq.items.map(q => ({ '@type': 'Question', name: q.q, acceptedAnswer: { '@type': 'Answer', text: q.a } }))
            });
        }
        const jEl = document.getElementById('ld-journal');
        if (jEl && d.journalPage && Array.isArray(d.journalPage.items) && d.journalPage.items.length) {
            const base = location.origin + location.pathname;
            const logo = new URL('assets/images/logo.png', location.href).href;
            jEl.textContent = JSON.stringify({
                '@context': 'https://schema.org', '@type': 'ItemList',
                itemListElement: d.journalPage.items.map((it, i) => ({
                    '@type': 'ListItem', position: i + 1,
                    item: {
                        '@type': 'Article', headline: it.title || '', description: it.excerpt || '',
                        datePublished: isoDateRu(it.date), inLanguage: 'ru',
                        author: { '@type': 'Organization', name: 'Абсолем ПроРост' },
                        publisher: { '@type': 'Organization', name: 'Абсолем ПроРост', logo: { '@type': 'ImageObject', url: logo } },
                        mainEntityOfPage: base
                    }
                }))
            });
        }

        const pageFile = location.pathname.split('/').pop() || 'index.html';
        const base = location.origin + location.pathname;
        const logo = new URL('assets/images/logo.png', location.href).href;

        // Услуги на главной (Service/OfferCatalog)
        if (pageFile === 'index.html' || pageFile === '') {
            const svc = (d.services && d.services.items) || [];
            const svcEl = getLdEl('ld-service');
            if (svc.length) {
                svcEl.textContent = JSON.stringify({
                    '@context': 'https://schema.org', '@type': 'OfferCatalog',
                    name: (d.services && d.services.title) || 'Услуги',
                    url: base,
                    itemListElement: svc.map((s, i) => ({
                        '@type': 'Offer', position: i + 1,
                        itemOffered: {
                            '@type': 'Service',
                            name: s.title || '',
                            description: s.text || '',
                            areaServed: { '@type': 'Country', name: 'Россия' },
                            provider: { '@type': 'Organization', name: 'Абсолем ПроРост', url: base, logo }
                        }
                    }))
                });
            } else if (svcEl.parentNode) {
                svcEl.parentNode.removeChild(svcEl);
            }
        }

        // Отзывы на странице «Отзывы» (Review/ItemList)
        if (pageFile === 'reviews.html') {
            const items = ((d.reviewsPage && d.reviewsPage.items) || []).filter(r => !r.status || r.status === 'published');
            const revEl = getLdEl('ld-reviews');
            if (items.length) {
                revEl.textContent = JSON.stringify({
                    '@context': 'https://schema.org', '@type': 'ItemList',
                    itemListElement: items.map((r, i) => ({
                        '@type': 'ListItem', position: i + 1,
                        item: {
                            '@type': 'Review',
                            author: { '@type': 'Person', name: r.name || 'Клиент' },
                            reviewRating: { '@type': 'Rating', ratingValue: Number(r.rating) || 5, bestRating: 5, worstRating: 1 },
                            reviewBody: r.text || '',
                            itemReviewed: { '@type': 'Service', name: 'Профориентация и карьерное консультирование', provider: { '@type': 'Organization', name: 'Абсолем ПроРост', url: base, logo } }
                        }
                    }))
                });
            } else if (revEl.parentNode) {
                revEl.parentNode.removeChild(revEl);
            }
        }

        // Профиль специалиста на странице «О себе»
        if (pageFile === 'about.html') {
            const personEl = getLdEl('ld-person');
            personEl.textContent = JSON.stringify({
                '@context': 'https://schema.org', '@type': 'ProfilePage',
                url: base,
                inLanguage: 'ru',
                mainEntity: {
                    '@type': 'Person',
                    name: 'Образовательный консультант «Абсолем ПроРост»',
                    jobTitle: 'Образовательный консультант, профориентолог',
                    description: (d.aboutPage && (d.aboutPage.bioText || d.aboutPage.text)) || '',
                    image: new URL(((d.aboutPage && d.aboutPage.photos && d.aboutPage.photos[0] && d.aboutPage.photos[0].src) || 'assets/images/about-workspace.jpg'), location.href).href,
                    worksFor: { '@type': 'Organization', name: 'Абсолем ПроРост', url: new URL('index.html', location.href).href, logo },
                    knowsAbout: ['Профориентация', 'Карьерное консультирование', 'Выбор вуза и СПО', 'Стратегическое тьюторство']
                }
            });
        }
    };

    // ========== ГЛАВНЫЙ РЕНДЕР ==========
    const PAGE_KEY_BY_FILE = { '': 'index', 'index.html': 'index', 'about.html': 'about', 'journal.html': 'journal', 'reviews.html': 'reviews', 'documents.html': 'documents', 'parents.html': 'parents', 'teens.html': 'teens' };
    const upsertMeta = (attr, key, content) => {
        if (!content && content !== '') return;
        let el = document.head.querySelector(`meta[${attr}="${key}"]`);
        if (!el) {
            el = document.createElement('meta');
            el.setAttribute(attr, key);
            document.head.appendChild(el);
        }
        el.setAttribute('content', content);
    };

    const renderSeo = (d) => {
        const key = PAGE_KEY_BY_FILE[location.pathname.split('/').pop() || ''];
        const seo = d.seo && d.seo.pages && key ? d.seo.pages[key] : null;
        if (!seo) return;
        if (seo.title) document.title = seo.title;
        if (seo.description) upsertMeta('name', 'description', seo.description);
        if (seo.ogTitle) upsertMeta('property', 'og:title', seo.ogTitle);
        if (seo.ogDescription) upsertMeta('property', 'og:description', seo.ogDescription);
        upsertMeta('name', 'twitter:card', 'summary_large_image');
        if (seo.ogTitle) upsertMeta('name', 'twitter:title', seo.ogTitle);
        if (seo.ogDescription) upsertMeta('name', 'twitter:description', seo.ogDescription);
        if (seo.ogImage) {
            let abs = seo.ogImage;
            try { abs = new URL(seo.ogImage, location.href).href; } catch (e) {}
            upsertMeta('property', 'og:image', abs);
            upsertMeta('name', 'twitter:image', abs);
        }
        const canonical = location.origin + location.pathname;
        upsertMeta('property', 'og:url', canonical);
    };

    const renderAll = () => {
        if (!window.ObrazStore) return;
        const d = window.ObrazStore.load();
        const h = cheapHash(d);
        if (h === lastHash) return;
        lastHash = h;
        renderSeo(d);
        renderJsonLd(d);
        renderHeader(d);
        renderHero(d);
        renderMarquee(d);
        renderAbout(d);
        renderAudience(d);
        renderGuarantees(d);
        renderDirections(d);
        renderServices(d);
        renderProcess(d);
        renderResult(d);
        renderEvents(d);
        renderReviewsPreview(d);
        renderFaq(d);
        renderContact(d);
        renderFooterContacts(d);
        renderAboutPage(d);
        renderJournalPage(d);
        renderReviewsPage(d);
        renderDocumentsPage(d);
        renderSubPage(d);
        if (window.ObrazQuiz && window.ObrazQuiz.render) window.ObrazQuiz.render(d);
    };

    // ===== События: запись и лайтбокс сертификатов =====
    let certLightbox = null;
    const closeCertLightbox = () => {
        if (!certLightbox) return;
        certLightbox.classList.remove('is-open');
        certLightbox.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
    };
    const openCertLightbox = (src, title) => {
        if (!src) return;
        if (!certLightbox) {
            certLightbox = document.createElement('div');
            certLightbox.className = 'cert-lightbox';
            certLightbox.setAttribute('role', 'dialog');
            certLightbox.setAttribute('aria-modal', 'true');
            certLightbox.setAttribute('aria-label', 'Просмотр сертификата');
            certLightbox.setAttribute('aria-hidden', 'true');
            certLightbox.innerHTML = '<button type="button" class="cert-lightbox__close" aria-label="Закрыть">×</button><figure class="cert-lightbox__figure"><img class="cert-lightbox__img" src="" alt=""><figcaption class="cert-lightbox__cap"></figcaption></figure>';
            document.body.appendChild(certLightbox);
            certLightbox.addEventListener('click', (e) => {
                if (e.target === certLightbox || (e.target instanceof Element && e.target.closest('.cert-lightbox__close'))) closeCertLightbox();
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && certLightbox && certLightbox.classList.contains('is-open')) closeCertLightbox();
            });
        }
        const img = certLightbox.querySelector('.cert-lightbox__img');
        img.src = src;
        img.alt = title || 'Сертификат';
        certLightbox.querySelector('.cert-lightbox__cap').textContent = title || '';
        certLightbox.classList.add('is-open');
        certLightbox.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
        setTimeout(() => { try { certLightbox.querySelector('.cert-lightbox__close').focus(); } catch (e) {} }, 60);
    };

    document.addEventListener('click', (e) => {
        const t = e.target instanceof Element ? e.target : null;
        if (!t) return;
        const certBtn = t.closest('[data-cert-open]');
        if (certBtn) {
            e.preventDefault();
            const title = certBtn.getAttribute('data-cert-title') || '';
            if (window.ObrazAnalytics && window.ObrazAnalytics.event) window.ObrazAnalytics.event('cert-open', title || 'certificate');
            openCertLightbox(certBtn.getAttribute('data-cert-open'), title);
            return;
        }
        const signupBtn = t.closest('[data-event-signup]');
        if (signupBtn) {
            e.preventDefault();
            const title = signupBtn.getAttribute('data-event-title') || '';
            if (window.ObrazAnalytics && window.ObrazAnalytics.event) window.ObrazAnalytics.event('event-signup', title || 'event');
            const form = document.getElementById('contactForm');
            const msg = form && form.querySelector('[name="message"]');
            if (msg) {
                const filled = 'Хочу записаться на событие «' + title + '».';
                if (!msg.value.trim() || /^Хочу записаться на событие/.test(msg.value.trim())) msg.value = filled;
                try { msg.dispatchEvent(new Event('input', { bubbles: true })); } catch (err) {}
                form.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
                setTimeout(() => {
                    const nameEl = form.querySelector('[name="name"]');
                    if (nameEl) { try { nameEl.focus({ preventScroll: true }); } catch (err) {} }
                }, 500);
                if (window.ObrazToast) window.ObrazToast.show('Добавили событие в форму — заполните имя и контакт');
            } else if (window.ObrazChat) {
                window.ObrazChat.open();
            }
        }
    });

    const boot = () => {
        if (!window.ObrazStore || !window.OBRAZ_DEFAULTS) { setTimeout(boot, 50); return; }
        renderAll();
        // Повторный рендер после применения темы/reveal, чтобы элементы стали видимы
        setTimeout(() => {
            document.querySelectorAll('.reveal').forEach(el => el.classList.add('is-visible'));
        }, 200);
    };

    document.addEventListener('DOMContentLoaded', boot);
    window.addEventListener('obraz:data-changed', () => { lastHash = ''; renderAll(); });

    window.ObrazRender = { renderAll, cheapHash };
})();
