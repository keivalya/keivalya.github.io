// The theme button. At rest it's a plain outlined icon. On a click a glass
// lens fades in over it; inside, the moon slips into a solar eclipse and
// bursts into a sun (or the sun dims back through the eclipse into a moon),
// the new theme spreads out of the button across the page, and the lens fades
// back into the outline. Each glyph stage keeps the length measured frame by
// frame from the reference recording; the page itself changes faster (reveal
// and dim). SPEED scales everything at once (2 = twice as fast).
(() => {
    const SPEED = 1;
    const BLEND_MS = 280;   // how long a mid-switch reversal takes to settle onto the new path
    const MASK_CORE = 0.45; // solid share of the reveal mask in style.css; the rest is its soft edge

    const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
    const lerp = (a, b, k) => a + (b - a) * k;
    const smooth = k => k * k * (3 - 2 * k);
    const smoothRange = (a, b, x) => smooth(clamp01((x - a) / (b - a)));

    // Holds and eases: keys [[t, value], ...], smoothstep between neighbours.
    function ramp(keys) {
        return t => {
            if (t <= keys[0][0]) return keys[0][1];
            for (let i = 1; i < keys.length; i++) {
                if (t <= keys[i][0]) {
                    const [t0, v0] = keys[i - 1];
                    const [t1, v1] = keys[i];
                    return lerp(v0, v1, smooth((t - t0) / (t1 - t0)));
                }
            }
            return keys[keys.length - 1][1];
        };
    }

    // Measured paths: a monotone cubic through the keys (Fritsch-Carlson), so
    // the motion is smooth and never overshoots a key.
    function curve(keys) {
        const n = keys.length;
        const xs = keys.map(k => k[0]);
        const ys = keys.map(k => k[1]);
        const d = [];
        const m = new Array(n);
        for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
        m[0] = d[0];
        m[n - 1] = d[n - 2];
        for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
        for (let i = 0; i < n - 1; i++) {
            if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
            const a = m[i] / d[i];
            const b = m[i + 1] / d[i];
            const h = a * a + b * b;
            if (h > 9) {
                const s = 3 / Math.sqrt(h);
                m[i] = s * a * d[i];
                m[i + 1] = s * b * d[i];
            }
        }
        return t => {
            if (t <= xs[0]) return ys[0];
            if (t >= xs[n - 1]) return ys[n - 1];
            let i = 0;
            while (t > xs[i + 1]) i++;
            const h = xs[i + 1] - xs[i];
            const u = (t - xs[i]) / h;
            const u2 = u * u;
            const u3 = u2 * u;
            return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * h * m[i] +
                (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * h * m[i + 1];
        };
    }

    // Piecewise-linear map through [[x, y], ...] keys (x increasing).
    function linear(keys) {
        return x => {
            if (x <= keys[0][0]) return keys[0][1];
            for (let i = 1; i < keys.length; i++) {
                if (x <= keys[i][0]) {
                    const [x0, y0] = keys[i - 1];
                    const [x1, y1] = keys[i];
                    return lerp(y0, y1, (x - x0) / (x1 - x0));
                }
            }
            return keys[keys.length - 1][1];
        };
    }

    // Seconds from the click. lift swells the lens while the sky changes,
    // m turns the moon into the eclipse ring, s turns the ring into the sun.
    // phase marks how far along the glyph is (0 moon ... 4 sun at rest) so a
    // click mid-switch can turn around from the same point on the other path.
    const TO_LIGHT = {
        toLight: true,
        end: 3,
        flip: 0.6,    // the page starts to light up from the button as the eclipse forms
        look: 1.88,   // the button's own glass turns light as the sun bursts
        lift: ramp([[0, 0], [0.35, 1], [2, 1.15], [2.6, 1], [3, 0]]),
        m: curve([[0.3, 0], [0.4, 0.12], [0.53, 0.45], [0.67, 0.72], [0.8, 0.9], [0.95, 1]]),
        s: curve([[1.73, 0], [1.83, 0.2], [1.93, 0.4], [2.05, 0.55], [2.15, 0.65], [2.25, 0.75], [2.6, 1]]),
        glint: ramp([[1.1, 0], [1.4, 1], [1.5, 1], [1.75, 0]]),
        glintSpan: [1.1, 1.75],
        glintAngle: [-50, -5],
        dim: ramp([[0.05, 0], [0.6, 0.45]]), // the sky darkens as the moon covers the sun, until the light comes
        phase: [[0, 0], [0.3, 0.5], [0.95, 1], [1.73, 2], [2.6, 3], [3, 4]],
        reveal: { duration: 0.85, easing: 'cubic-bezier(.2, .2, .6, 1)' }
    };

    const TO_DARK = {
        toLight: false,
        end: 2.95,
        flip: 0.15,   // the light starts drawing back into the button
        look: 0.9,    // the button's own glass turns dark
        lift: ramp([[0, 0], [0.25, 1], [2, 1.2], [2.6, 1], [2.95, 0]]),
        m: curve([[2.15, 1], [2.22, 0.75], [2.3, 0.45], [2.4, 0.2], [2.55, 0]]),
        s: curve([[0.7, 1], [0.95, 0.45], [1.05, 0.32], [1.15, 0.2], [1.25, 0.06], [1.32, 0]]),
        glint: ramp([[1.3, 0], [1.5, 1], [1.6, 1], [1.85, 0]]),
        glintSpan: [1.3, 1.85],
        glintAngle: [-50, -10],
        dim: ramp([[1.1, 0], [1.4, 0.42], [1.95, 0.42], [2.45, 0]]), // lifts as the moon comes back
        phase: [[0, 4], [0.7, 3], [1.32, 2], [2.15, 1], [2.55, 0.5], [2.95, 0]],
        reveal: { duration: 0.8, easing: 'cubic-bezier(.25, .5, .5, 1)' }
    };

    for (const tl of [TO_LIGHT, TO_DARK]) {
        tl.phaseAt = linear(tl.phase);
        // phase only ever moves one way along a timeline, so it inverts.
        const inv = tl.phase.map(([t, u]) => [u, t]);
        tl.timeAt = linear(tl.toLight ? inv : inv.reverse());
    }

    // Ring -> sun, keyed on s: rays sprout from the ring, the ring fades into
    // a dark disc, then the disc shrinks while the rays draw in.
    const sunCore = curve([[0, 0.84], [0.2, 0.84], [0.4, 0.88], [0.6, 0.76], [0.8, 0.64], [1, 0.56]]);
    const rayIn = curve([[0, 1.12], [0.2, 1.1], [0.4, 0.96], [0.6, 0.86], [0.8, 0.81], [1, 0.79]]);
    const rayOut = curve([[0, 1.12], [0.2, 1.2], [0.4, 1.28], [0.6, 1.24], [0.8, 1.19], [1, 1.16]]);
    const rayAlpha = ramp([[0, 0], [0.12, 1]]);
    const ringAlpha = ramp([[0.2, 1], [0.42, 0]]);
    const sunAlpha = ramp([[0.15, 0], [0.4, 1]]);
    const RAYS = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
    // The outlined rest icons, in glyph units (the glyph's radius is 1). While
    // the lens fades in or out the glyph takes on their proportions, so the
    // crossfade reads as the outline filling in rather than two icons.
    const REST_MOON = { r: 1.031, biteOff: 0.501, biteR: 0.635 };
    const REST_SUN = { core: 0.51, rayIn: 0.833, rayOut: 1.042, ray: 0.1875 };
    const MOON_RGB = [246, 241, 231];
    const RING_RGB = [244, 228, 196];

    const REST_DARK = { phase: 0, lift: 0, m: 0, s: 0, glint: 0, glintAngle: 0, dim: 0, light: false };
    const REST_LIGHT = { phase: 4, lift: 0, m: 1, s: 1, glint: 0, glintAngle: 0, dim: 0, light: true };

    let el = null;          // cached parts of the button
    let anim = null;        // the running switch
    let activeVT = null;    // the running view transition
    let vtAnimation = null; // its mask animation

    const reducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const bodyIsLight = () => document.body.classList.contains('light-mode');

    function applyTheme(isDark) {
        document.body.classList.toggle('dark-mode', isDark);
        document.body.classList.toggle('light-mode', !isDark);
    }

    // The button reports the theme it is heading to from the moment it's clicked.
    function setTarget(isDark) {
        try { localStorage.setItem('theme', isDark ? 'dark' : 'light'); } catch (e) { }
        if (el) el.btn.setAttribute('aria-checked', String(isDark));
    }

    function getEclipse() {
        if (!el.eclipse) {
            el.eclipse = document.createElement('div');
            el.eclipse.className = 'tt-eclipse';
            el.eclipse.setAttribute('aria-hidden', 'true');
            document.body.appendChild(el.eclipse);
        }
        return el.eclipse;
    }

    function setDim(value) {
        if (!value && !el.eclipse) return;
        const eclipse = getEclipse();
        eclipse.style.opacity = value.toFixed(3);
        eclipse.style.visibility = value > 0.002 ? 'visible' : 'hidden';
    }

    function stateAt(tl, t) {
        const g = clamp01((t - tl.glintSpan[0]) / (tl.glintSpan[1] - tl.glintSpan[0]));
        const st = {
            phase: tl.phaseAt(t),
            lift: tl.lift(t),
            m: tl.m(t),
            s: tl.s(t),
            glint: tl.glint(t),
            glintAngle: lerp(tl.glintAngle[0], tl.glintAngle[1], g),
            dim: tl.dim(t),
            light: t >= tl.look ? tl.toLight : !tl.toLight
        };
        // Once the page has turned light the eclipse is over.
        if (tl.toLight && bodyIsLight()) st.dim = 0;
        return st;
    }

    function blend(a, b, k) {
        const out = {};
        for (const key in b) out[key] = typeof b[key] === 'number' ? lerp(a[key], b[key], k) : b[key];
        return out;
    }

    const f4 = x => x.toFixed(4);

    function render(st) {
        const { btn, rest, live, glass, lens, glyph, bite, moon, corona, core, rays, rayLines, glint } = el;
        const lift = st.lift;
        // The lens shows only while it is lifted: it comes in as it swells
        // and dissolves back into the outlined icon as it settles.
        const shown = clamp01(lift);
        live.style.opacity = shown.toFixed(3);
        rest.style.opacity = (1 - shown).toFixed(3);
        glass.style.transform = `scale(${f4(1 + 0.05 * lift)})`;
        lens.style.opacity = Math.min(lift, 1).toFixed(3);
        glyph.style.transform = `scale(${f4(1 + 0.03 * lift)})`;

        // Moon -> ring: the dark bite grows to full size first, then slides
        // to the centre until only a thin bright ring is left.
        const m = st.m;
        const s = st.s;
        const grow = 1 - Math.pow(1 - Math.min(m / 0.5, 1), 2);
        const biteR = lerp(REST_MOON.biteR, 0.7823, shown);
        const off = lerp(REST_MOON.biteOff, 0.2633, shown) * Math.pow(1 - m, 1.5);
        moon.setAttribute('r', f4(lerp(REST_MOON.r, 1, shown)));
        bite.setAttribute('cx', f4(off));
        bite.setAttribute('cy', f4(-off));
        bite.setAttribute('r', f4(biteR + (0.875 - biteR) * grow));
        const ring = ringAlpha(s);
        moon.style.opacity = ring.toFixed(3);
        moon.style.fill = `rgb(${MOON_RGB.map((c, i) => Math.round(lerp(c, RING_RGB[i], m))).join(',')})`;
        corona.style.opacity = (smoothRange(0.45, 1, m) * ring * 0.75).toFixed(3);

        // Ring -> sun.
        core.setAttribute('r', f4(lerp(REST_SUN.core, sunCore(s), shown)));
        core.style.opacity = Math.max(0.6 * smoothRange(0.4, 1, m), sunAlpha(s)).toFixed(3);
        const ri = lerp(REST_SUN.rayIn, rayIn(s), shown);
        const ro = lerp(REST_SUN.rayOut, rayOut(s), shown);
        rays.style.opacity = rayAlpha(s).toFixed(3);
        rays.style.strokeWidth = f4(lerp(REST_SUN.ray, lerp(0.1, 0.13, s), shown));
        for (let i = 0; i < 8; i++) {
            const [cx, sy] = RAYS[i];
            const line = rayLines[i];
            line.setAttribute('x1', f4(cx * ri));
            line.setAttribute('y1', f4(sy * ri));
            line.setAttribute('x2', f4(cx * ro));
            line.setAttribute('y2', f4(sy * ro));
        }

        // The diamond-ring glint travelling along the eclipse.
        glint.style.opacity = (0.9 * st.glint).toFixed(3);
        if (st.glint > 0) {
            const a = st.glintAngle * Math.PI / 180;
            glint.setAttribute('transform', `translate(${f4(Math.cos(a) * 0.97)} ${f4(Math.sin(a) * 0.97)})`);
        }

        const look = st.light ? 'light' : 'dark';
        if (btn.dataset.look !== look) btn.dataset.look = look;
        setDim(st.dim);
    }

    // Finish the running theme reveal at once. Its mask animation has to be
    // cancelled too: starting a new transition while it still runs hangs Chrome.
    function finishViewTransition() {
        if (vtAnimation) { vtAnimation.cancel(); vtAnimation = null; }
        if (activeVT) { activeVT.skipTransition(); activeVT = null; }
    }

    // Change the page's theme. Toward light it spreads out of the button;
    // toward dark the light draws back into it from the edges of the screen.
    function flipTheme(toLight, tl) {
        const isDark = !toLight;
        finishViewTransition();
        if (!document.startViewTransition || reducedMotion()) {
            applyTheme(isDark);
            if (toLight) setDim(0);
            return;
        }

        const k = el.btn.getBoundingClientRect();
        const x = k.left + k.width / 2;
        const y = k.top + k.height / 2;
        const w = window.innerWidth;
        const h = window.innerHeight;
        const far = Math.max(Math.hypot(x, y), Math.hypot(w - x, y), Math.hypot(x, h - y), Math.hypot(w - x, h - y));
        const R = (far / MASK_CORE) * 1.02;
        const root = document.documentElement;
        const cls = toLight ? 'tt-vt-in' : 'tt-vt-out';
        root.classList.remove('tt-vt-in', 'tt-vt-out');
        root.classList.add(cls);

        const transition = document.startViewTransition(() => {
            applyTheme(isDark);
            // The new page is captured right after this, so the eclipse's
            // shade has to go now, not on the next frame.
            if (toLight) setDim(0);
        });
        activeVT = transition;

        transition.ready.then(() => {
            if (activeVT !== transition) return;
            const small = { maskSize: '0px 0px', webkitMaskSize: '0px 0px', maskPosition: `${x}px ${y}px`, webkitMaskPosition: `${x}px ${y}px` };
            const large = {
                maskSize: `${2 * R}px ${2 * R}px`, webkitMaskSize: `${2 * R}px ${2 * R}px`,
                maskPosition: `${x - R}px ${y - R}px`, webkitMaskPosition: `${x - R}px ${y - R}px`
            };
            vtAnimation = root.animate(toLight ? [small, large] : [large, small], {
                duration: (tl.reveal.duration * 1000) / SPEED,
                easing: tl.reveal.easing,
                fill: 'both',
                pseudoElement: toLight ? '::view-transition-new(root)' : '::view-transition-old(root)'
            });
        }).catch(() => { });

        const done = () => {
            if (activeVT === transition) { activeVT = null; vtAnimation = null; }
            if (!activeVT) root.classList.remove(cls);
        };
        transition.finished.then(done, done);
    }

    function frame(now) {
        if (!anim) return;
        const tl = anim.tl;
        const t = ((now - anim.start) / 1000) * SPEED;
        let st = stateAt(tl, Math.min(t, tl.end));
        if (anim.from) {
            const k = (now - anim.blendStart) / BLEND_MS;
            if (k >= 1) anim.from = null;
            else st = blend(anim.from, st, smooth(k));
        }
        if (!anim.flipped && t >= tl.flip) {
            anim.flipped = true;
            flipTheme(tl.toLight, tl);
        }
        render(st);
        anim.last = st;
        if (t >= tl.end && !anim.from) {
            anim = null;
            el.btn.classList.remove('is-animating');
            render(tl.toLight ? REST_LIGHT : REST_DARK);
            return;
        }
        requestAnimationFrame(frame);
    }

    function start(toLight) {
        const tl = toLight ? TO_LIGHT : TO_DARK;
        const now = performance.now();
        if (anim && anim.last) {
            // Clicked mid-switch: turn around from where the glyph is, easing
            // every part of the button onto the other path.
            const t0 = tl.timeAt(anim.last.phase);
            const from = anim.last;
            finishViewTransition();
            anim = { tl, start: now - (t0 * 1000) / SPEED, from, blendStart: now, flipped: t0 >= tl.flip, last: from };
            const shouldBeLight = anim.flipped ? toLight : !toLight;
            if (bodyIsLight() !== shouldBeLight) flipTheme(shouldBeLight, tl);
            return;
        }
        const wasRunning = !!anim;
        anim = { tl, start: now, from: null, blendStart: now, flipped: false, last: null };
        el.btn.classList.add('is-animating');
        if (!wasRunning) requestAnimationFrame(frame);
    }

    function toggleTheme() {
        // Flip from where the switch is heading, not from what the page shows.
        const headingDark = anim ? !anim.tl.toLight : !bodyIsLight();
        const nextDark = !headingDark;
        // Every flip, including ones clicked mid-switch, for js/eggs.js and js/haptics.js.
        document.dispatchEvent(new CustomEvent('theme:toggle', { detail: { dark: nextDark } }));
        setTarget(nextDark);

        if (!el || reducedMotion()) {
            const wasAnimating = !!anim;
            anim = null;
            finishViewTransition();
            applyTheme(nextDark);
            if (el) {
                el.btn.classList.remove('is-animating');
                render(nextDark ? REST_DARK : REST_LIGHT);
            }
            if (wasAnimating) setDim(0);
            return;
        }
        start(!nextDark);
    }

    window.toggleTheme = toggleTheme;

    document.addEventListener('DOMContentLoaded', () => {
        const btn = document.getElementById('theme-toggle');
        if (btn) {
            const q = sel => btn.querySelector(sel);
            el = {
                btn,
                rest: q('.tt-rest'),
                live: q('.tt-live'),
                glass: q('.tt-glass'),
                lens: q('.tt-lens'),
                glyph: q('.tt-glyph'),
                bite: q('.tt-bite'),
                moon: q('.tt-moon'),
                corona: q('.tt-corona'),
                core: q('.tt-core'),
                rays: q('.tt-rays'),
                rayLines: Array.from(btn.querySelectorAll('.tt-rays line')),
                glint: q('.tt-glint'),
                eclipse: null
            };
            const isDark = !bodyIsLight();
            btn.setAttribute('aria-checked', String(isDark));
            render(isDark ? REST_DARK : REST_LIGHT);

            btn.addEventListener('click', toggleTheme);
            // Rapid clicks shouldn't select the text around the button.
            btn.addEventListener('mousedown', event => { if (event.detail > 1) event.preventDefault(); });

            // While the theme spreads, the page is painted from snapshots, so
            // clicks land on <html> instead of the button. Send clicks on the
            // button's spot to it without suppressing clicks elsewhere.
            document.addEventListener('click', event => {
                if (!activeVT || btn.contains(event.target)) return;
                const r = btn.getBoundingClientRect();
                const pad = 4;
                if (event.clientX >= r.left - pad && event.clientX <= r.right + pad &&
                    event.clientY >= r.top - pad && event.clientY <= r.bottom + pad) {
                    toggleTheme();
                }
            });
        }

        const yearElement = document.getElementById('year');
        if (yearElement) {
            yearElement.textContent = new Date().getFullYear();
        }
    });
})();
