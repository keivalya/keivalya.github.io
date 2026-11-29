// Small haptic cues on phones.
// Android: the Vibration API, with a pattern per cue.
// iPhone (iOS 18+): Safari has no Vibration API, but toggling a hidden
// <input type="checkbox" switch> plays the system haptic tick, so each pulse
// becomes one tick.
// Laptops and desktops: browsers can't drive trackpad haptics, so this does
// nothing there.
(() => {
    const touchFirst = matchMedia('(pointer: coarse)');
    const canVibrate = typeof navigator.vibrate === 'function';
    const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    let switchLabel = null;
    function iosTick() {
        if (!switchLabel) {
            switchLabel = document.createElement('label');
            switchLabel.setAttribute('aria-hidden', 'true');
            switchLabel.style.display = 'none';
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.setAttribute('switch', '');
            input.tabIndex = -1;
            switchLabel.appendChild(input);
            // Keep these synthetic clicks away from the page's own click handlers.
            switchLabel.addEventListener('click', event => event.stopPropagation());
            document.body.appendChild(switchLabel);
        }
        switchLabel.click();
    }

    // pattern: [buzz ms, pause ms, buzz ms, ...]
    function pulse(pattern) {
        if (!touchFirst.matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        if (canVibrate) {
            try { navigator.vibrate(pattern); } catch (e) { /* blocked until the first tap */ }
            return;
        }
        if (isIOS) {
            let at = 0;
            pattern.forEach((ms, i) => {
                if (i % 2 === 0) setTimeout(iosTick, at);
                at += ms;
            });
        }
    }

    // iOS only has one kind of tick, so cues differ by rhythm as well as length.
    window.haptics = {
        tap: () => pulse([10, 45, 10]),     // a button press: a quick "ti-tick"
        photo: () => pulse([26]),           // a photo switch: one fuller pulse
        tick: () => pulse([8]),             // one card flying past in a shuffle
        land: () => pulse([18, 70, 28])     // the shuffle stops: ta-dum
    };

    // Buttons. The theme toggle is announced by toggle-theme.js instead, since
    // taps during its transition don't land on the button itself.
    document.addEventListener('click', event => {
        const button = event.target.closest && event.target.closest('button');
        if (button && button.id !== 'theme-toggle') window.haptics.tap();
    });
    document.addEventListener('theme:toggle', () => window.haptics.tap());
})();
