// The portrait is a small deck of cards.
// Click: the next photo fades in.
// Double-click (or double-tap): the top card slides out to the right with a
// slight tilt, tucks under the deck, and the next photo is revealed.
(() => {
    const deck = document.getElementById('hero-deck');
    const data = window.heroPhotos;
    if (!deck || !data || data.list.length < 2) return;

    const photos = data.list;
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const following = i => (i + 1) % photos.length;
    let index = data.index;
    let top = deck.querySelector('.hero-img');
    let under = top.cloneNode(false);
    under.removeAttribute('id');
    under.removeAttribute('fetchpriority');
    under.removeAttribute('src');
    under.alt = '';
    under.setAttribute('aria-hidden', 'true');
    under.classList.add('is-under');
    deck.prepend(under);

    function preload() {
        const src = photos[following(index)][0];
        if (under.getAttribute('src') !== src) under.src = src;
    }
    // Don't compete with the first paint for bandwidth.
    if (document.readyState === 'complete') preload();
    else addEventListener('load', preload, { once: true });

    const bezier = (p, t) => {
        const u = 1 - t;
        return u * u * u * p[0] + 3 * u * u * t * p[1] + 3 * u * t * t * p[2] + t * t * t * p[3];
    };
    const easeOut = t => 1 - (1 - t) * (1 - t);
    const easeInOut = t => (1 - Math.cos(Math.PI * t)) / 2;
    const place = (card, x, y, angle, scale) => {
        card.style.transform = `translate(${x}px, ${y}px) rotate(${angle}deg) scale(${scale})`;
    };
    const tween = (duration, step) => new Promise(resolve => {
        const start = performance.now();
        const frame = now => {
            const t = Math.min(1, (now - start) / duration);
            step(t);
            if (t < 1) requestAnimationFrame(frame);
            else resolve();
        };
        requestAnimationFrame(frame);
    });

    let busy = false;
    // Runs one move from the top card to the next one, then resets the deck.
    async function advance(move) {
        if (busy) return;
        busy = true;
        preload();
        try { await under.decode(); } catch (e) { /* reveal it anyway */ }

        const outgoing = top;
        const incoming = under;
        const next = following(index);
        if (!reducedMotion.matches) await move(outgoing, incoming);

        outgoing.classList.add('is-under');
        incoming.classList.remove('is-under');
        // Rest positions come from the classes again.
        for (const card of [outgoing, incoming]) {
            card.style.transform = '';
            card.style.opacity = '';
            card.style.zIndex = '';
        }
        incoming.alt = photos[next][1];
        incoming.removeAttribute('aria-hidden');
        outgoing.alt = '';
        outgoing.setAttribute('aria-hidden', 'true');
        top = incoming;
        under = outgoing;
        index = next;
        try { sessionStorage.setItem('heroPhotoIdx', String(index)); } catch (e) { }
        preload();
        busy = false;
    }

    // Single click: lay the next card on top and fade it in.
    const fade = (outgoing, incoming) => {
        incoming.style.zIndex = '3';
        incoming.style.transform = 'none';
        incoming.style.opacity = '0';
        return tween(180, t => { incoming.style.opacity = String(easeOut(t)); });
    };

    // Double-click: pull the top card out along a small arc, then tuck it under.
    const shuffleMove = async (outgoing, incoming) => {
        const w = deck.clientWidth;
        const tilt = 5;
        // Control points (x and y, in px) of the two spline segments.
        const outX = [0, 0.08 * w, 0.17 * w, 0.20 * w];
        const outY = [0, -0.04 * w, -0.05 * w, -0.02 * w];
        const backX = [outX[3], 0.18 * w, 0.05 * w, 0];
        const backY = [outY[3], 0.016 * w, 0.012 * w, 0];

        outgoing.classList.add('is-lifted');
        await tween(280, t => {
            const e = easeOut(t);
            place(outgoing, bezier(outX, e), bezier(outY, e), tilt * e, 1);
        });

        // Drop the card behind the deck, then slide it back in underneath.
        place(incoming, 0, 0, 0, 0.97);
        outgoing.classList.add('is-under');
        incoming.classList.remove('is-under');
        await tween(420, t => {
            const e = easeInOut(t);
            place(outgoing, bezier(backX, e), bezier(backY, e), tilt * (1 - e), 1 - 0.03 * e);
            place(incoming, 0, 0, 0, 0.97 + 0.03 * easeOut(Math.min(1, t * 1.6)));
        });
        outgoing.classList.remove('is-lifted');
    };

    const change = () => advance(fade);
    const shuffle = () => advance(shuffleMove);

    // Tell a double click from a single one, for mouse and touch alike. A single
    // click waits briefly so the start of a double-click doesn't skip a photo.
    let lastClick = 0;
    let singleTimer = 0;
    deck.addEventListener('mousedown', event => {
        if (event.detail > 1) event.preventDefault(); // no text selection on double-click
    });
    deck.addEventListener('click', () => {
        const now = performance.now();
        clearTimeout(singleTimer);
        if (now - lastClick < 300) {
            lastClick = 0;
            shuffle();
            return;
        }
        lastClick = now;
        singleTimer = setTimeout(change, 300);
    });

    // The command palette's "Next photo" uses the shuffle.
    window.cycleHeroPhoto = shuffle;
})();
