function applyTheme(isDark) {
    document.body.classList.toggle('dark-mode', isDark);
    document.body.classList.toggle('light-mode', !isDark);
    try { localStorage.setItem('theme', isDark ? 'dark' : 'light'); } catch (e) { }
    const btn = document.getElementById('theme-toggle');
    if (btn) {
        btn.setAttribute('aria-pressed', String(isDark));
        btn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    }
}

// A damped spring sampled into a CSS linear() easing, so motion overshoots a
// little and settles instead of just slowing down. zeta: damping ratio,
// omega: natural frequency (rad/s), seconds: how long to run it.
function springEasing(zeta, omega, seconds) {
    const steps = 60;
    const wd = omega * Math.sqrt(1 - zeta * zeta);
    const points = [];
    for (let i = 0; i <= steps; i++) {
        const t = (seconds * i) / steps;
        const x = 1 - Math.exp(-zeta * omega * t) * (Math.cos(wd * t) + ((zeta * omega) / wd) * Math.sin(wd * t));
        points.push(i === steps ? 1 : Number(x.toFixed(4)));
    }
    const supported = window.CSS && CSS.supports && CSS.supports('transition-timing-function', 'linear(0, 1)');
    return {
        duration: seconds * 1000,
        easing: supported ? `linear(${points.join(', ')})` : 'cubic-bezier(0.34, 1.56, 0.64, 1)'
    };
}

// The reveal opens on a gently damped spring; the new page and the icon land
// on a bouncier one.
const THEME_REVEAL = springEasing(0.75, 20, 0.32);
const THEME_BOUNCE = springEasing(0.45, 35, 0.32);

// The theme the running transition is heading to, so a click mid-transition
// flips from there rather than from whatever the page shows at that instant.
let activeTransition = null;
let pendingDark = null;
let revealAnimations = [];

// Finish the running reveal at once. Its animations on the snapshot layer have
// to be cancelled too: starting a new transition while they still run hangs
// Chrome.
function finishActiveTransition() {
    revealAnimations.forEach(animation => animation.cancel());
    revealAnimations = [];
    if (activeTransition) activeTransition.skipTransition();
}

function toggleTheme(originEvent) {
    const currentDark = pendingDark !== null ? pendingDark : document.body.classList.contains('dark-mode');
    const nextDark = !currentDark;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Every flip, including ones clicked mid-transition, for js/eggs.js to count.
    document.dispatchEvent(new CustomEvent('theme:toggle', { detail: { dark: nextDark } }));

    if (!document.startViewTransition || reduced) {
        finishActiveTransition();
        activeTransition = null;
        pendingDark = null;
        applyTheme(nextDark);
        return;
    }

    const btn = document.getElementById('theme-toggle');
    let x = window.innerWidth - 36;
    let y = 32;
    if (originEvent && typeof originEvent.clientX === 'number' && (originEvent.clientX || originEvent.clientY)) {
        x = originEvent.clientX;
        y = originEvent.clientY;
    } else if (btn) {
        const rect = btn.getBoundingClientRect();
        x = rect.left + rect.width / 2;
        y = rect.top + rect.height / 2;
    }

    const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
    );

    // A click mid-transition snaps the running reveal to its end and starts a
    // fresh one, so rapid clicks each get their own reveal.
    finishActiveTransition();
    pendingDark = nextDark;
    const transition = document.startViewTransition(() => {
        if (activeTransition === transition) applyTheme(nextDark);
    });
    activeTransition = transition;
    const done = () => {
        if (activeTransition === transition) {
            activeTransition = null;
            pendingDark = null;
            revealAnimations = [];
        }
    };
    transition.finished.then(done, done);

    transition.ready.then(() => {
        if (activeTransition !== transition) return; // already replaced by a newer click
        const root = document.documentElement;
        revealAnimations = [
            // Reach a little past the far corner so the spring's settle never
            // uncovers it again.
            root.animate(
                {
                    clipPath: [
                        `circle(0px at ${x}px ${y}px)`,
                        `circle(${endRadius * 1.04}px at ${x}px ${y}px)`
                    ]
                },
                { ...THEME_REVEAL, pseudoElement: '::view-transition-new(root)' }
            ),
            // The new theme springs out from the button: a slight zoom that
            // overshoots and settles.
            root.animate(
                {
                    transformOrigin: [`${x}px ${y}px`, `${x}px ${y}px`],
                    transform: ['scale(0.97)', 'scale(1)']
                },
                { ...THEME_BOUNCE, pseudoElement: '::view-transition-new(root)' }
            )
        ];
        const icon = btn && btn.querySelector(nextDark ? '.icon-sun' : '.icon-moon');
        if (icon) {
            icon.animate(
                { transform: ['rotate(-90deg) scale(0.4)', 'rotate(0deg) scale(1)'] },
                THEME_BOUNCE
            );
        }
    }).catch(() => { });
}

document.addEventListener('DOMContentLoaded', function () {
    const isDark = document.body.classList.contains('dark-mode');
    const btn = document.getElementById('theme-toggle');
    if (btn) {
        btn.setAttribute('aria-pressed', String(isDark));
        btn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
        btn.addEventListener('click', toggleTheme);
        // Rapid clicks shouldn't select the text around the button.
        btn.addEventListener('mousedown', event => { if (event.detail > 1) event.preventDefault(); });

        // While a transition runs the page is painted from snapshots, so clicks
        // land on <html> instead of the button. Send clicks on the button's spot
        // to it without suppressing mouse interactions elsewhere.
        document.addEventListener('click', event => {
            if (!activeTransition || btn.contains(event.target)) return;
            const r = btn.getBoundingClientRect();
            const pad = 4;
            if (event.clientX >= r.left - pad && event.clientX <= r.right + pad &&
                event.clientY >= r.top - pad && event.clientY <= r.bottom + pad) {
                toggleTheme(event);
            }
        });
    }

    const yearElement = document.getElementById('year');
    if (yearElement) {
        yearElement.textContent = new Date().getFullYear();
    }
});
