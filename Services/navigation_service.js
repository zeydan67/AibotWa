async function handleNextPage(page, config) {
    if (!config.AUTO_CONTINUE_NEXT_PAGE) return false;

    // BOLT OPTIMIZATION: Parallelize frame evaluations to reduce round-trip latency from O(N) to O(1).
    const results = await Promise.all(page.frames().map(async (frame) => {
        try {
            return await frame.evaluate((excludeSelectors) => {
                const terms = [
                    'next', 'selanjutnya', 'lanjut', 'berikutnya', 'halaman berikut', '>', '»',
                    'materi berikutnya', 'unit berikutnya', 'lanjutkan', 'selesai', 'finish',
                    'checkpoint', 'tugas berikutnya', 'kuis berikutnya'
                ];
                // BOLT OPTIMIZATION: Use NodeList directly and manual loop for maximum performance
                const elements = document.querySelectorAll('a, button, [role="button"], span, .next-btn, .forward-btn, .next-button, .btn-next');

                // BOLT OPTIMIZATION: Memoize sticky/fixed check to avoid redundant getComputedStyle calls
                const stickyCache = new Map();
                const isStickyOrFixed = (el) => {
                    let current = el;
                    while (current && current !== document.body) {
                        if (stickyCache.has(current)) return stickyCache.get(current);
                        const style = window.getComputedStyle(current);
                        const isSticky = style.position === 'fixed' || style.position === 'sticky';
                        if (isSticky) {
                            stickyCache.set(current, true);
                            return true;
                        }
                        current = current.parentElement;
                    }
                    if (el) stickyCache.set(el, false);
                    return false;
                };

                for (let i = 0; i < elements.length; i++) {
                    const el = elements[i];
                    try {
                        // BOLT OPTIMIZATION: Visibility check first to avoid expensive attribute/text lookups
                        const isVisible = el.offsetWidth > 0 && el.offsetHeight > 0;
                        if (!isVisible) continue;

                        const rel = (el.getAttribute('rel') || '').toLowerCase();
                        const cls = typeof el.className === 'string' ? el.className.toLowerCase() : '';
                        const matchesRel = rel === 'next' || cls.includes('next-button') || cls.includes('btn-next') || cls.includes('next-btn');

                        const ariaLabel = (el.getAttribute('aria-label') || '').toLowerCase();
                        const title = (el.getAttribute('title') || '').toLowerCase();

                        // BOLT OPTIMIZATION: Hierarchical text check - only access innerText if other attributes don't match
                        let isMatch = matchesRel || terms.some(t => ariaLabel.includes(t) || title.includes(t));
                        if (!isMatch) {
                            const text = (el.innerText || '').toLowerCase().trim();
                            isMatch = terms.some(t => text === t || (text.length < 30 && text.includes(t)));
                        }

                        if (!isMatch) continue;

                        const role = el.getAttribute('role') || '';
                        // Strict exclusion: exclude if inside navigation containers, sticky/fixed elements, or menu items
                        const isExcluded = (excludeSelectors && el.closest(excludeSelectors)) ||
                                           el.closest('nav') ||
                                           el.closest('header') ||
                                           el.closest('footer') ||
                                           el.closest('aside') ||
                                           ['menuitem', 'option', 'combobox'].includes(role) ||
                                           el.getAttribute('aria-haspopup') === 'true' ||
                                           el.closest('[role="navigation"]') ||
                                           el.closest('[role="menubar"]') ||
                                           el.closest('[role="menu"]') ||
                                           (el.closest('ul') && (cls.includes('menu') || cls.includes('nav'))) ||
                                           isStickyOrFixed(el);

                        if (!isExcluded) {
                            el.click();
                            return true;
                        }
                    } catch (e) {
                        continue;
                    }
                }
                return false;
            }, config.EXCLUDE_SELECTORS);
        } catch (e) {
            return false;
        }
    }));

    const found = results.some(r => r);

    if (found) {
        console.log("[+] Berpindah ke halaman berikutnya...");
        try {
            await Promise.race([
                page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 8000 }),
                new Promise(r => setTimeout(r, 5000))
            ]).catch(() => {});
        } catch (e) {}
        return true;
    }
    return false;
}
module.exports = { handleNextPage };
