// The portrait is a small deck of cards.
// Click: the top card tilts out to the right along a small spline arc, tucks
// under the deck, and the next photo is revealed.
// Double-click (or double-tap): a quick run of those flips that slows down like
// a slot machine reel and stops on a random photo.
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
    under.decoding = 'async';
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

    // Pull the top card out along a small arc with a 5° tilt, drop it behind
    // the deck, and slide it back in underneath. `total` is the whole move in ms;
    // `onDrop` runs the moment the card goes behind the deck.
    async function tilt(outgoing, incoming, total, onDrop) {
        const w = deck.clientWidth;
        const angle = 5;
        // Control points (x and y, in px) of the two spline segments.
        const outX = [0, 0.08 * w, 0.17 * w, 0.20 * w];
        const outY = [0, -0.04 * w, -0.05 * w, -0.02 * w];
        const backX = [outX[3], 0.18 * w, 0.05 * w, 0];
        const backY = [outY[3], 0.016 * w, 0.012 * w, 0];

        outgoing.classList.add('is-lifted');
        await tween(total * 0.4, t => {
            const e = easeOut(t);
            place(outgoing, bezier(outX, e), bezier(outY, e), angle * e, 1);
        });
        place(incoming, 0, 0, 0, 0.97);
        outgoing.classList.add('is-under');
        incoming.classList.remove('is-under');
        if (onDrop) onDrop();
        await tween(total * 0.6, t => {
            const e = easeInOut(t);
            place(outgoing, bezier(backX, e), bezier(backY, e), angle * (1 - e), 1 - 0.03 * e);
            place(incoming, 0, 0, 0, 0.97 + 0.03 * easeOut(Math.min(1, t * 1.6)));
        });
        outgoing.classList.remove('is-lifted');
    }

    // One card move to photo `next`. With no time (or reduced motion) it swaps.
    async function flip(next, total, onDrop) {
        if (under.getAttribute('src') !== photos[next][0]) under.src = photos[next][0];
        // Decode before changing layers so failures leave the visible card intact.
        await under.decode();
        if (!under.complete || !under.naturalWidth) throw new Error('Portrait did not load');
        const outgoing = top;
        const incoming = under;
        if (total && !reducedMotion.matches) await tilt(outgoing, incoming, total, onDrop);
        else if (onDrop) onDrop();

        outgoing.classList.add('is-under');
        incoming.classList.remove('is-under');
        // Rest positions come from the classes again.
        outgoing.style.transform = '';
        incoming.style.transform = '';
        incoming.alt = photos[next][1];
        incoming.removeAttribute('aria-hidden');
        outgoing.alt = '';
        outgoing.setAttribute('aria-hidden', 'true');
        top = incoming;
        under = outgoing;
        index = next;
    }

    let busy = false, pending = null;
    const haptic = name => { if (window.haptics) window.haptics[name](); };

    async function request(action) {
        if (busy) { pending = action; return; }
        busy = true;
        deck.setAttribute('aria-busy', 'true');
        try {
            await action();
            try { sessionStorage.setItem('heroPhotoIdx', String(index)); } catch (e) { }
        } catch (e) {
            window.showSiteToast?.('Photo unavailable. Please try again.');
        } finally {
            busy = false;
            deck.removeAttribute('aria-busy');
            preload();
            if (pending) { const next = pending; pending = null; request(next); }
        }
    }
    function nextPhoto() {
        return request(async () => {
            haptic('photo');
            await flip(following(index), 300);
        });
    }

    async function spin() {
        let target;
        do { target = Math.floor(Math.random() * photos.length); } while (target === index);
        if (reducedMotion.matches) {
            await flip(target, 0, () => haptic('land'));
            return;
        }
        const flips = 7;
        let shown = index;
        for (let i = 0; i < flips; i++) {
            let pick = target;
            if (i < flips - 1) {
                // Any photo but the one showing, and never the winner just before it lands.
                do { pick = Math.floor(Math.random() * photos.length); }
                while (pick === shown || (i === flips - 2 && pick === target));
            }
            // Fast at first, then slowing down like a reel coming to a stop.
            const last = i === flips - 1;
            await flip(pick, 65 + 235 * Math.pow(i / (flips - 1), 4), () => haptic(last ? 'land' : 'tick'));
            shown = pick;
        }
    }

    // A first click responds immediately; a second queues the familiar shuffle.
    let lastClick = -Infinity;
    deck.setAttribute('role', 'button');
    deck.tabIndex = 0;
    deck.setAttribute('aria-label', 'Next portrait photo. Double-click or press Shift+Enter to shuffle.');
    deck.addEventListener('mousedown', event => {
        if (event.detail > 1) event.preventDefault();
    });
    deck.addEventListener('click', () => {
        const now = performance.now();
        if (now - lastClick < 300) {
            lastClick = -Infinity;
            request(spin);
        } else {
            lastClick = now;
            nextPhoto();
        }
    });
    deck.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            if (!event.repeat) event.shiftKey ? request(spin) : nextPhoto();
        }
    });

    // The command palette's "Next photo" does a single flip.
    window.cycleHeroPhoto = nextPhoto;
})();
