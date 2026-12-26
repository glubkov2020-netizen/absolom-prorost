/* Сервис-воркер «Абсолем ПроПрост»: офлайн-режим и ускорение повторных загрузок */
const VERSION = 'obraz-v3';
const CORE = [
    './',
    './index.html',
    './about.html',
    './parents.html',
    './teens.html',
    './journal.html',
    './reviews.html',
    './documents.html',
    './404.html',
    './offline.html',
    './css/site.bundle.css?v=8',
    './js/site.bundle.js?v=12',
    './assets/fonts/fonts.css?v=2',
    './assets/fonts/manrope.woff2',
    './assets/fonts/unbounded.woff2',
    './assets/images/logo.webp',
    './assets/images/logo.png',
    './assets/images/favicon.svg',
    './manifest.json'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(VERSION).then((cache) => cache.addAll(CORE.map((u) => new Request(u, { cache: 'reload' })))).catch(() => {}).then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
    );
});

const isStaticAsset = (url) => /\.(?:css|js|woff2?|ttf|png|jpe?g|webp|avif|svg|gif|ico)(?:\?.*)?$/i.test(url.pathname) || url.pathname.indexOf('/assets/fonts/') !== -1;

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;
    // Не кэшируем админку, служебные запросы и data.json (он всегда должен быть свежим)
    if (url.pathname.endsWith('/data.json') || /\/js\/admin\.js|\/admin\//.test(url.pathname)) return;

    // Навигация: сеть → иначе офлайн-страница
    if (req.mode === 'navigate') {
        event.respondWith(
            fetch(req)
                .then((res) => {
                    const copy = res.clone();
                    caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
                    return res;
                })
                .catch(() => caches.match(req).then((r) => r || caches.match('./offline.html')))
        );
        return;
    }

    // Статика: кэш → сеть с обновлением кэша (stale-while-revalidate)
    if (isStaticAsset(url)) {
        event.respondWith(
            caches.match(req).then((cached) => {
                const network = fetch(req).then((res) => {
                    if (res && res.ok) {
                        const copy = res.clone();
                        caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
                    }
                    return res;
                }).catch(() => cached);
                return cached || network;
            })
        );
    }
});
