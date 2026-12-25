(function () {
    const links = Array.from(document.querySelectorAll('.doc-toc a'));
    if (!links.length) return;
    const map = new Map();
    links.forEach(a => {
        const id = (a.getAttribute('href') || '').replace('#', '');
        const sec = id ? document.getElementById(id) : null;
        if (sec) map.set(sec, a);
    });
    if (!map.size) return;

    const setActive = (link) => {
        links.forEach(a => a.classList.toggle('is-active', a === link));
    };

    if ('IntersectionObserver' in window) {
        let visible = new Map();
        const obs = new IntersectionObserver((entries) => {
            entries.forEach(en => {
                if (en.isIntersecting) visible.set(en.target, en.boundingClientRect.top);
                else visible.delete(en.target);
            });
            if (!visible.size) return;
            let best = null;
            let bestTop = Infinity;
            visible.forEach((top, sec) => {
                if (top < bestTop) { bestTop = top; best = sec; }
            });
            if (best && map.has(best)) setActive(map.get(best));
        }, { rootMargin: '-90px 0px -65% 0px', threshold: 0 });
        map.forEach((_, sec) => obs.observe(sec));
    }
})();
