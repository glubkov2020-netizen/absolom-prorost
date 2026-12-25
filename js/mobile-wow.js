(function () {
    const MQ = window.matchMedia('(max-width: 768px)');
    const REDUCE = window.matchMedia('(prefers-reduced-motion: reduce)');

    const CAROUSELS = [
        '#directions .cards',
        '#services .services__grid',
        '#process .steps',
        '.journal__grid',
        '[data-values] .cards',
        '[data-sub-cards]'
    ];

    const REVEAL_SELECTORS = [
        '.section__head',
        '.about__text',
        '.about__stats',
        '.result__inner',
        '.quiz__shell',
        '.contact__info',
        '.contact .form',
        '.profile__photos',
        '.profile__bio',
        '.reviews__empty',
        '.docs__list',
        '.subpage-list',
        '.footer__cta'
    ];

    const escAttr = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const safeStore = () => {
        try {
            if (window.ObrazStore && window.ObrazStore.load) return window.ObrazStore.load();
        } catch (e) {}
        return window.OBRAZ_DEFAULTS || {};
    };

    let revealObserver = null;
    let revealFallback = null;
    let heroBtn = null;
    let themeObserver = null;

    // =========================================================
    // КАРУСЕЛИ
    // =========================================================
    const updateActiveDot = (container) => {
        const dots = container.nextElementSibling;
        if (!dots || !dots.classList.contains('m-dots')) return;
        const first = container.children[0];
        if (!first) return;
        const step = first.getBoundingClientRect().width + 12 || 1;
        const idx = Math.max(0, Math.min(container.children.length - 1, Math.round(container.scrollLeft / step)));
        const kids = dots.children;
        for (let i = 0; i < kids.length; i++) {
            const d = kids[i];
            const active = i === idx;
            if (active) {
                d.classList.add('is-active');
                d.setAttribute('aria-current', 'true');
            } else {
                d.classList.remove('is-active');
                d.removeAttribute('aria-current');
            }
        }
    };

    const syncDots = (container) => {
        const dots = container.nextElementSibling;
        if (!dots || !dots.classList.contains('m-dots')) return;
        const count = container.children.length;
        if (dots.children.length !== count) {
            dots.innerHTML = '';
            for (let i = 0; i < count; i++) {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'm-dot' + (i === 0 ? ' is-active' : '');
                b.dataset.idx = String(i);
                b.setAttribute('aria-label', 'Слайд ' + (i + 1));
                dots.appendChild(b);
            }
        }
    };

    const ensureCarousel = (container) => {
        if (!MQ.matches) return;
        const count = container.children.length;
        if (count < 2) return;

        if (container.dataset.mCarousel !== '1') {
            container.dataset.mCarousel = '1';
            container.classList.add('m-carousel');

            const prev = container.previousElementSibling;
            if (!prev || !prev.classList.contains('m-carousel-hint')) {
                const hint = document.createElement('div');
                hint.className = 'm-carousel-hint';
                hint.setAttribute('aria-hidden', 'true');
                hint.innerHTML = 'Листайте <span>→</span>';
                container.parentNode.insertBefore(hint, container);
            }

            const next = container.nextElementSibling;
            let dots = next && next.classList.contains('m-dots') ? next : null;
            if (!dots) {
                dots = document.createElement('div');
                dots.className = 'm-dots';
                container.parentNode.insertBefore(dots, container.nextSibling);
                dots.addEventListener('click', (e) => {
                    const b = e.target.closest('.m-dot');
                    if (!b) return;
                    const idx = Number(b.dataset.idx);
                    const target = container.children[idx];
                    if (!target) return;
                    const cRect = container.getBoundingClientRect();
                    const tRect = target.getBoundingClientRect();
                    const left = Math.max(0, container.scrollLeft + (tRect.left - cRect.left) - 16);
                    try {
                        container.scrollTo({ left, behavior: REDUCE.matches ? 'auto' : 'smooth' });
                    } catch (err) {
                        container.scrollLeft = left;
                    }
                    const hint = container.previousElementSibling;
                    if (hint && hint.classList.contains('m-carousel-hint')) hint.classList.add('is-hidden');
                });
            }

            let ticking = false;
            const onScroll = () => {
                if (ticking) return;
                ticking = true;
                requestAnimationFrame(() => {
                    ticking = false;
                    updateActiveDot(container);
                    const hint = container.previousElementSibling;
                    if (hint && hint.classList.contains('m-carousel-hint') && container.scrollLeft > 12) {
                        hint.classList.add('is-hidden');
                    }
                });
            };
            container._mOnScroll = onScroll;
            container.addEventListener('scroll', onScroll, { passive: true });
        }

        syncDots(container);
    };

    const decorateCarousels = () => {
        if (!MQ.matches) return;
        CAROUSELS.forEach(sel => {
            document.querySelectorAll(sel).forEach(ensureCarousel);
        });
    };

    // =========================================================
    // HERO: КНОПКА «СМОТРЕТЬ НАПРАВЛЕНИЯ»
    // =========================================================
    const ensureHeroScroll = () => {
        if (!MQ.matches || heroBtn) return;
        const heroInner = document.querySelector('.hero__inner');
        if (!heroInner || !document.getElementById('directions')) return;

        heroBtn = document.createElement('button');
        heroBtn.type = 'button';
        heroBtn.className = 'm-hero-scroll';
        heroBtn.innerHTML = 'Смотреть направления <span aria-hidden="true">↓</span>';
        heroBtn.addEventListener('click', () => {
            const target = document.getElementById('directions');
            if (!target) return;
            const y = Math.max(0, target.getBoundingClientRect().top + window.scrollY - 70);
            try {
                window.scrollTo({ top: y, behavior: REDUCE.matches ? 'auto' : 'smooth' });
            } catch (e) {
                window.scrollTo(0, y);
            }
            setTimeout(() => {
                if (Math.abs(window.scrollY - y) > 180) window.scrollTo(0, y);
            }, 650);
        });
        heroInner.appendChild(heroBtn);
    };

    // =========================================================
    // МЕНЮ: КОНТАКТЫ И ПЕРЕКЛЮЧАТЕЛЬ ТЕМЫ
    // =========================================================
    const syncNavContacts = () => {
        const extra = document.querySelector('.m-nav-extra');
        if (!extra) return;
        const d = safeStore();
        const tg = extra.querySelector('[data-nav="tg"]');
        const wa = extra.querySelector('[data-nav="wa"]');
        if (tg && d.site && d.site.telegram) tg.href = d.site.telegram;
        if (wa && d.site && d.site.whatsapp) wa.href = d.site.whatsapp;
    };

    const buildNavExtra = () => {
        const nav = document.getElementById('nav');
        if (!nav || nav.querySelector('.m-nav-extra')) return;
        const d = safeStore();
        const tg = (d.site && d.site.telegram) || '#';
        const wa = (d.site && d.site.whatsapp) || '#';

        const extra = document.createElement('div');
        extra.className = 'm-nav-extra';
        extra.innerHTML = `
            <div class="m-nav-row">
                <a class="m-nav-chip" data-nav="tg" href="${escAttr(tg)}" target="_blank" rel="noopener">Telegram</a>
                <a class="m-nav-chip" data-nav="wa" href="${escAttr(wa)}" target="_blank" rel="noopener">WhatsApp</a>
            </div>
            <button type="button" class="m-nav-theme" id="mNavTheme">
                <span>Оформление</span>
                <span class="m-nav-theme-val"></span>
            </button>
            <p class="m-nav-note">Онлайн и офлайн · отвечаю в течение рабочего дня</p>
        `;
        nav.appendChild(extra);

        const themeBtn = extra.querySelector('#mNavTheme');
        const val = extra.querySelector('.m-nav-theme-val');
        const syncTheme = () => {
            const dark = document.documentElement.getAttribute('data-theme') === 'dark';
            if (val) val.textContent = dark ? '☀ Светлая тема' : '☾ Тёмная тема';
        };
        syncTheme();

        themeBtn.addEventListener('click', () => {
            const sw = document.getElementById('themeSwitch');
            if (sw) sw.click();
            requestAnimationFrame(syncTheme);
        });

        if ('MutationObserver' in window) {
            themeObserver = new MutationObserver(syncTheme);
            themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
        }
    };

    // =========================================================
    // ЛЁГКОЕ ПОЯВЛЕНИЕ БЛОКОВ ПРИ ПРОКРУТКЕ
    // =========================================================
    const showAllReveal = () => {
        document.querySelectorAll('.m-reveal').forEach(el => el.classList.add('is-in'));
    };

    const setupReveal = () => {
        if (!MQ.matches || REDUCE.matches) return;
        if (!('IntersectionObserver' in window)) return;

        if (!revealObserver) {
            revealObserver = new IntersectionObserver((entries) => {
                entries.forEach(en => {
                    if (en.isIntersecting) {
                        en.target.classList.add('is-in');
                        revealObserver.unobserve(en.target);
                    }
                });
            }, { threshold: 0.06, rootMargin: '0px 0px -24px 0px' });
        }

        REVEAL_SELECTORS.forEach(sel => {
            document.querySelectorAll(sel).forEach(el => {
                if (el.classList.contains('m-reveal')) return;
                el.classList.add('m-reveal');
                revealObserver.observe(el);
            });
        });

        if (!revealFallback) {
            revealFallback = setTimeout(showAllReveal, 2200);
        }
    };

    // =========================================================
    // ЗАПУСК / ОЧИСТКА
    // =========================================================
    const decorate = () => {
        if (!MQ.matches) return;
        if (!REDUCE.matches) document.documentElement.classList.add('m-motion');
        decorateCarousels();
        ensureHeroScroll();
        buildNavExtra();
        syncNavContacts();
        setupReveal();
    };

    const cleanup = () => {
        document.documentElement.classList.remove('m-motion');
        if (revealFallback) { clearTimeout(revealFallback); revealFallback = null; }
        if (revealObserver) { revealObserver.disconnect(); revealObserver = null; }
        document.querySelectorAll('.m-carousel').forEach(el => {
            el.classList.remove('m-carousel');
            if (el._mOnScroll) {
                el.removeEventListener('scroll', el._mOnScroll);
                delete el._mOnScroll;
            }
            delete el.dataset.mCarousel;
        });
        document.querySelectorAll('.m-dots, .m-carousel-hint').forEach(el => el.remove());
        document.querySelectorAll('.m-reveal').forEach(el => el.classList.remove('m-reveal', 'is-in'));
        if (heroBtn) { heroBtn.remove(); heroBtn = null; }
        const extra = document.querySelector('.m-nav-extra');
        if (extra) extra.remove();
        if (themeObserver) { themeObserver.disconnect(); themeObserver = null; }
    };

    const init = () => {
        const apply = () => { if (MQ.matches) decorate(); else cleanup(); };
        apply();

        if (MQ.addEventListener) MQ.addEventListener('change', apply);
        else if (MQ.addListener) MQ.addListener(apply);

        window.addEventListener('obraz:data-changed', () => {
            if (MQ.matches) setTimeout(decorate, 40);
        });
        window.addEventListener('load', () => {
            if (MQ.matches) decorate();
        }, { once: true });

        if ('MutationObserver' in window) {
            const main = document.querySelector('main');
            if (!main) return;
            let timer = null;
            const mo = new MutationObserver(() => {
                if (!MQ.matches) return;
                clearTimeout(timer);
                timer = setTimeout(decorate, 120);
            });
            mo.observe(main, { childList: true, subtree: true });
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
