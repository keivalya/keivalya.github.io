// Quiet Cmd+K / Ctrl+K command palette.
(() => {
    let overlay, dialog, input, listEl, activeIndex = 0, filtered = [], lastFocus = null;

    const backgroundState = new Map();

    function getSections() {
        return [...document.querySelectorAll('body > .container > section')]
            .map(section => {
                const heading = section.querySelector('h2');
                if (!heading) return null;
                const label = heading.textContent.trim().replace(/\s+/g, ' ');
                return {
                    group: '',
                    label,
                    keywords: label.toLowerCase(),
                    run: () => {
                        section.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
                        section.tabIndex = -1;
                        section.focus({ preventScroll: true });
                    }
                };
            })
            .filter(Boolean);
    }

    function getCommands() {
        const isDark = document.body.classList.contains('dark-mode');
        return [
            ...getSections(),
            {
                group: 'links',
                label: 'Email',
                hint: 'keivalyapandya@gmail.com',
                keywords: 'email mail contact copy',
                run: () => {
                    const email = 'keivalyapandya@gmail.com';
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        navigator.clipboard.writeText(email).then(() => {
                            if (window.showSiteToast) window.showSiteToast('Copied keivalyapandya@gmail.com');
                        }).catch(() => { window.location.href = 'mailto:' + email; });
                    } else {
                        window.location.href = 'mailto:' + email;
                    }
                }
            },
            {
                group: 'links',
                label: 'CV',
                hint: 'PDF',
                keywords: 'cv resume pdf',
                run: () => window.open('resume.pdf', '_blank', 'noopener')
            },
            {
                group: 'links',
                label: 'GitHub',
                hint: '@keivalya',
                keywords: 'github code repos',
                run: () => window.open('https://github.com/keivalya', '_blank', 'noopener')
            },
            {
                group: 'links',
                label: 'Scholar',
                hint: 'Papers',
                keywords: 'google scholar papers citations publications',
                run: () => window.open('https://scholar.google.com/citations?user=Swvp-1MAAAAJ', '_blank', 'noopener')
            },
            {
                group: 'links',
                label: 'LinkedIn',
                hint: 'Profile',
                keywords: 'linkedin work',
                run: () => window.open('https://linkedin.com/in/keivalya', '_blank', 'noopener')
            },
            {
                group: 'links',
                label: 'X',
                hint: '@keivalyap',
                keywords: 'x twitter social',
                run: () => window.open('https://x.com/keivalyap', '_blank', 'noopener')
            },
            {
                group: 'settings',
                label: isDark ? 'Light mode' : 'Dark mode',
                hint: 'Theme',
                keywords: 'theme dark light mode appearance',
                run: () => { if (typeof toggleTheme === 'function') toggleTheme(); }
            },
            {
                group: 'settings',
                label: 'Next photo',
                hint: 'Hero',
                keywords: 'photo portrait picture avatar randomize',
                run: () => { if (typeof window.cycleHeroPhoto === 'function') window.cycleHeroPhoto(); }
            }
        ];
    }

    function ensureDOM() {
        if (overlay) return;
        overlay = document.createElement('div');
        overlay.className = 'cmd-overlay';
        overlay.setAttribute('aria-hidden', 'true');
        overlay.innerHTML = `
            <div class="cmd-dialog" role="dialog" aria-modal="true" aria-label="Command palette">
                <div class="cmd-head">
                    <input role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="cmd-results" type="text" class="cmd-input" placeholder="Type a command or search..." autocomplete="off" spellcheck="false" aria-label="Search commands">
                </div>
                <div id="cmd-results" class="cmd-list" role="listbox" aria-label="Commands"></div>
            </div>
        `;
        dialog = overlay.querySelector('.cmd-dialog');
        input = overlay.querySelector('.cmd-input');
        listEl = overlay.querySelector('.cmd-list');

        overlay.addEventListener('click', e => {
            if (e.target === overlay) close();
        });

        overlay.addEventListener('wheel', event => {
            if (!event.target.closest('.cmd-list')) event.preventDefault();
        }, { passive: false });
        overlay.addEventListener('touchmove', event => {
            if (!event.target.closest('.cmd-list')) event.preventDefault();
        }, { passive: false });

        input.addEventListener('input', () => {
            activeIndex = 0;
            render();
        });

        input.addEventListener('keydown', e => {
            if (e.key === 'Tab') {
                e.preventDefault();
                input.focus();
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (filtered.length) {
                    activeIndex = (activeIndex + 1) % filtered.length;
                    updateActive();
                }
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (filtered.length) {
                    activeIndex = (activeIndex - 1 + filtered.length) % filtered.length;
                    updateActive();
                }
            } else if (e.key === 'Enter') {
                e.preventDefault();
                if (filtered[activeIndex]) execute(filtered[activeIndex]);
            } else if (e.key === 'Escape') {
                e.preventDefault();
                close();
            }
        });

        document.body.appendChild(overlay);
    }

    function render() {
        const q = input.value.trim().toLowerCase();
        const all = getCommands();
        filtered = q
            ? all.filter(c => (c.label + ' ' + (c.hint || '') + ' ' + c.keywords).toLowerCase().includes(q))
            : all;

        if (!filtered.length) {
            input.removeAttribute('aria-activedescendant');
            listEl.innerHTML = '<div class="cmd-empty" role="status">No matching commands.</div>';
            return;
        }

        let html = '';
        filtered.forEach((cmd, idx) => {
            if (idx > 0 && cmd.group !== filtered[idx - 1].group) {
                html += '<div class="cmd-divider" role="separator"></div>';
            }
            const active = idx === activeIndex ? ' is-active' : '';
            const hint = cmd.hint ? `<span class="cmd-hint">${cmd.hint}</span>` : '';
            html += `<button type="button" class="cmd-item${active}" role="option" id="cmd-option-${idx}" tabindex="-1" aria-selected="${idx === activeIndex}" data-idx="${idx}"><span>${cmd.label}</span>${hint}</button>`;
        });
        listEl.innerHTML = html;
        input.setAttribute('aria-activedescendant', `cmd-option-${activeIndex}`);

        listEl.querySelectorAll('.cmd-item').forEach(btn => {
            btn.addEventListener('mousedown', event => event.preventDefault());
            btn.addEventListener('mouseenter', () => {
                activeIndex = Number(btn.dataset.idx);
                updateActive();
            });
            btn.addEventListener('click', () => {
                const item = filtered[Number(btn.dataset.idx)];
                if (item) execute(item);
            });
        });
    }

    function updateActive() {
        listEl.querySelectorAll('.cmd-item').forEach(btn => {
            const isMatch = Number(btn.dataset.idx) === activeIndex;
            btn.classList.toggle('is-active', isMatch);
            btn.setAttribute('aria-selected', String(isMatch));
            if (isMatch) input.setAttribute('aria-activedescendant', btn.id);
            if (isMatch) btn.scrollIntoView({ block: 'nearest' });
        });
    }

    function execute(cmd) {
        close();
        cmd.run();
    }

    function open() {
        ensureDOM();
        lastFocus = document.activeElement === document.body ? document.getElementById('cmd-trigger') : document.activeElement;
        for (const child of document.body.children) {
            if (child === overlay || child.tagName === 'SCRIPT') continue;
            backgroundState.set(child, child.inert);
            child.inert = true;
        }
        input.value = '';
        activeIndex = 0;
        render();
        overlay.classList.add('is-open');
        overlay.setAttribute('aria-hidden', 'false');
        requestAnimationFrame(() => {
            if (overlay.classList.contains('is-open')) input.focus({ preventScroll: true });
        });
    }

    function close() {
        if (!overlay || !overlay.classList.contains('is-open')) return;
        overlay.classList.remove('is-open');
        backgroundState.forEach((inert, child) => { child.inert = inert; });
        backgroundState.clear();
        if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus({ preventScroll: true });
        overlay.setAttribute('aria-hidden', 'true');
    }

    document.addEventListener('keydown', e => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            if (overlay && overlay.classList.contains('is-open')) close();
            else open();
        } else if (e.key === 'Escape' && overlay && overlay.classList.contains('is-open')) {
            e.preventDefault();
            close();
        }
    });

    document.addEventListener('DOMContentLoaded', () => {
        const trigger = document.getElementById('cmd-trigger');
        if (trigger) {
            const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
            const keys = trigger.querySelector('.cmd-trigger-keys');
            if (keys) keys.textContent = isMac ? '⌘K' : 'Ctrl K';
            // Touch devices show a search icon instead of the shortcut.
            if (matchMedia('(hover: none) and (pointer: coarse)').matches) trigger.setAttribute('aria-label', 'Search');
            trigger.addEventListener('click', open);
        }
    });
})();
