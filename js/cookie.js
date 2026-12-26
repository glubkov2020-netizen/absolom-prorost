(function () {
    const KEY = 'obraz_cookie_consent';

    const has = () => { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } };
    const accept = () => { try { localStorage.setItem(KEY, '1'); } catch (e) {} };

    const mount = () => {
        if (has()) return;
        const el = document.createElement('div');
        el.className = 'cookie-banner';
        el.innerHTML = `
            <p class="cookie-banner__text">
                Мы используем cookies, чтобы сайт работал корректно и запоминал ваши предпочтения.
                <a href="documents.html">Политика обработки персональных данных</a>.
            </p>
            <div class="cookie-banner__actions">
                <button class="btn btn--primary" id="cookieAccept" style="padding:10px 18px;font-size:13px;">Принять</button>
            </div>
        `;
        document.body.appendChild(el);
        requestAnimationFrame(() => el.classList.add('is-visible'));
        el.querySelector('#cookieAccept').addEventListener('click', () => {
            accept();
            el.classList.remove('is-visible');
            setTimeout(() => el.remove(), 400);
        });
    };

    document.addEventListener('DOMContentLoaded', mount);
})();