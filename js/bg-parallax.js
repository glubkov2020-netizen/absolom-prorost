(function () {
    if (window.matchMedia('(hover: none)').matches) return;
    if (window.innerWidth <= 768) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    // Пишем transform только на слой фоновой сетки, а не CSS-переменные на <html>:
    // так браузер не пересчитывает стили всего документа при каждом движении мыши.
    const grid = document.querySelector('.site-bg__grid');
    if (!grid) return;
    grid.style.transition = 'none';

    let targetX = 0, targetY = 0;
    let currentX = 0, currentY = 0;
    let raf = null;
    let active = false;

    const onMove = (e) => {
        targetX = (e.clientX / window.innerWidth - 0.5) * 2;
        targetY = (e.clientY / window.innerHeight - 0.5) * 2;
        if (!active) {
            active = true;
            raf = requestAnimationFrame(tick);
        }
    };

    const tick = () => {
        currentX += (targetX - currentX) * 0.08;
        currentY += (targetY - currentY) * 0.08;
        grid.style.transform = 'translate3d(' + (-currentX * 4).toFixed(2) + 'px,' + (-currentY * 4).toFixed(2) + 'px,0)';
        if (Math.abs(targetX - currentX) > 0.001 || Math.abs(targetY - currentY) > 0.001) {
            raf = requestAnimationFrame(tick);
        } else {
            active = false;
        }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
})();
