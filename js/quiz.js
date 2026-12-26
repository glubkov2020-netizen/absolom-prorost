(function () {
    const root = () => document.getElementById('quizBody');
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const state = {
        step: 0,
        answers: {},
        done: false
    };

    const getData = () => {
        const store = window.ObrazStore && window.ObrazStore.load ? window.ObrazStore.load() : (window.OBRAZ_DEFAULTS || {});
        return store.quiz || {};
    };

    const formatNote = (format) => {
        if (format === 'online') return 'Формат встреч: онлайн — удобно из любого города.';
        if (format === 'offline') return 'Формат встреч: офлайн, место и время согласуем заранее.';
        return 'Формат встреч: обсудим на первой встрече — онлайн или офлайн.';
    };

    const progress = () => {
        const quiz = getData();
        const total = (quiz.questions || []).length;
        const bar = document.getElementById('quizProgressBar');
        const label = document.getElementById('quizProgressLabel');
        const pct = state.done ? 100 : Math.round((state.step / Math.max(1, total)) * 100);
        if (bar) bar.style.width = pct + '%';
        if (label) {
            label.textContent = state.done
                ? 'Готово — рекомендация ниже'
                : `Шаг ${state.step + 1} из ${total}`;
        }
    };

    const restart = () => {
        state.step = 0;
        state.answers = {};
        state.done = false;
        render();
    };

    const goToContact = (quiz, whoValue, goalLabel, formatValue) => {
        const res = (quiz.results || {})[whoValue] || {};
        const roles = { kid: 'parent', teen: 'parent', adult: 'adult', student: 'student' };
        const q = (quiz.questions || []);
        const whoLabel = (q[0]?.options || []).find(o => o.value === whoValue)?.label || '';
        const message = `Хочу обсудить: ${res.title || 'консультацию'}. ${formatNote(formatValue)} ${goalLabel ? 'Запрос: ' + goalLabel + '.' : ''}`.trim();
        if (window.ObrazPrefill) {
            window.ObrazPrefill({ role: roles[whoValue] || 'parent', message });
        } else {
            const contact = document.getElementById('contact');
            if (contact) contact.scrollIntoView({ behavior: 'smooth' });
        }
    };

    const bindResult = (quiz) => {
        const box = root();
        if (!box) return;
        const who = state.answers.who || 'teen';
        const res = (quiz.results || {})[who] || {};
        const goalOpt = (quiz.questions || [])
            .find(q => q.id === 'goal')?.options?.find(o => o.value === state.answers.goal);

        box.innerHTML = `
            <div class="quiz-result">
                <span class="quiz-result__badge">${esc(res.badge || 'Рекомендация')}</span>
                <h3 class="quiz-result__title">${esc(res.title || '')}</h3>
                <p class="quiz-result__text">${esc(res.text || '')}</p>
                <ul class="quiz-result__steps">
                    ${(res.steps || []).map(s => `<li>${esc(s)}</li>`).join('')}
                </ul>
                <p class="quiz-result__format">${esc(formatNote(state.answers.format))}</p>
                <div class="quiz-result__actions">
                    <button type="button" class="btn btn--primary" id="quizCta">${esc(res.cta || 'Записаться на встречу')} <span class="btn__arrow">→</span></button>
                    <a class="btn btn--ghost" id="quizTg" href="#" target="_blank" rel="noopener">Написать в Telegram</a>
                </div>
                <button type="button" class="quiz-result__again" id="quizAgain">Пройти заново</button>
            </div>
        `;
        const cta = document.getElementById('quizCta');
        if (cta) cta.addEventListener('click', () => goToContact(quiz, who, goalOpt ? goalOpt.label : '', state.answers.format));
        const tg = document.getElementById('quizTg');
        const site = (window.ObrazStore && window.ObrazStore.load().site) || {};
        if (tg) {
            if (site.telegram) tg.href = site.telegram;
            else tg.style.display = 'none';
        }
        const again = document.getElementById('quizAgain');
        if (again) again.addEventListener('click', restart);
        if (window.ObrazAnalytics && window.ObrazAnalytics.event) window.ObrazAnalytics.event('quiz-complete', res.title || who);
    };

    const bindQuestion = (quiz) => {
        const box = root();
        if (!box) return;
        const q = (quiz.questions || [])[state.step];
        if (!q) { state.done = true; bindResult(quiz); progress(); return; }

        box.innerHTML = `
            <div class="quiz-card">
                <p class="quiz-card__count">Вопрос ${state.step + 1} из ${(quiz.questions || []).length}</p>
                <h3 class="quiz-card__q">${esc(q.q)}</h3>
                <div class="quiz-card__options" role="group" aria-label="${esc(q.q)}">
                    ${(q.options || []).map(opt => `
                        <button type="button" class="quiz-option ${state.answers[q.id] === opt.value ? 'is-picked' : ''}" data-value="${esc(opt.value)}">
                            <span class="quiz-option__radio" aria-hidden="true"></span>
                            <span class="quiz-option__text">
                                <strong>${esc(opt.label)}</strong>
                                ${opt.hint ? `<small>${esc(opt.hint)}</small>` : ''}
                            </span>
                        </button>
                    `).join('')}
                </div>
                ${state.step > 0 ? '<button type="button" class="quiz-card__back" id="quizBack">← Назад</button>' : ''}
            </div>
        `;

        box.querySelectorAll('.quiz-option').forEach(btn => {
            btn.addEventListener('click', () => {
                state.answers[q.id] = btn.dataset.value;
                if (state.step + 1 >= (quiz.questions || []).length) {
                    state.done = true;
                    bindResult(quiz);
                } else {
                    state.step += 1;
                    bindQuestion(quiz);
                }
                progress();
            });
        });

        const back = document.getElementById('quizBack');
        if (back) back.addEventListener('click', () => {
            if (state.step > 0) { state.step -= 1; bindQuestion(quiz); progress(); }
        });
    };

    const render = (data) => {
        const box = root();
        if (!box) return;
        const quiz = data?.quiz || getData();
        if (!quiz || !(quiz.questions || []).length) return;

        const eyebrow = document.querySelector('#quiz .section__eyebrow');
        const title = document.querySelector('#quiz .section__title');
        const sub = document.querySelector('#quiz .section__sub');
        if (eyebrow) eyebrow.textContent = quiz.eyebrow || '';
        if (title) title.textContent = quiz.title || '';
        if (sub) sub.textContent = quiz.sub || '';

        if (!box.dataset.ready) {
            box.dataset.ready = '1';
            state.step = 0;
            state.answers = {};
            state.done = false;
        }

        if (state.done) bindResult(quiz);
        else bindQuestion(quiz);
        progress();
    };

    document.addEventListener('DOMContentLoaded', () => render());
    window.addEventListener('obraz:data-changed', () => {
        const box = root();
        if (box) { delete box.dataset.ready; }
        render();
    });
    window.ObrazQuiz = { render, restart };
})();
