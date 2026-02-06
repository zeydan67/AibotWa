async function handleNextPage(page, config) {
    if (!config.AUTO_CONTINUE_NEXT_PAGE) return false;

    // BOLT OPTIMIZATION: Parallelize frame evaluations to find the "Next" button faster across all frames.
    // This reduces round-trip latency from O(N) to O(1).
    const results = await Promise.all(page.frames().map(async (frame) => {
        try {
            return await frame.evaluate((excludeSelectors) => {
                const terms = [
                    'next', 'selanjutnya', 'lanjut', 'berikutnya', 'halaman berikut', '>', '»',
                    'materi berikutnya', 'unit berikutnya', 'lanjutkan', 'selesai', 'finish',
                    'checkpoint', 'tugas berikutnya', 'kuis berikutnya'
                ];
                const elements = Array.from(document.querySelectorAll('a, button, [role="button"], span, div.next-btn, .forward-btn, .next-button, .btn-next'));

                // BOLT OPTIMIZATION: Memoize sticky check to avoid redundant getComputedStyle calls
                const stickyCache = new Map();
                const isStickyOrFixed = (el) => {
                    if (!el || el === document.body) return false;
                    if (stickyCache.has(el)) return stickyCache.get(el);
                    const style = window.getComputedStyle(el);
                    const isSticky = style.position === 'fixed' || style.position === 'sticky';
                    const result = isSticky || isStickyOrFixed(el.parentElement);
                    stickyCache.set(el, result);
                    return result;
                };

                const nextBtn = elements.find(el => {
                    try {
                        // BOLT OPTIMIZATION: Check visibility first to skip hidden elements
                        // and avoid triggering expensive layout reflow via innerText.
                        const isVisible = el.offsetWidth > 0 && el.offsetHeight > 0;
                        if (!isVisible) return false;

                        const rel = (el.getAttribute('rel') || '').toLowerCase();
                        const cls = typeof el.className === 'string' ? el.className.toLowerCase() : '';
                        const matchesRel = rel === 'next' || cls.includes('next-button') || cls.includes('btn-next') || cls.includes('next-btn');

                        const ariaLabel = (el.getAttribute('aria-label') || '').toLowerCase();
                        const title = (el.getAttribute('title') || '').toLowerCase();
                        const matchesAttrs = terms.some(t => ariaLabel.includes(t) || title.includes(t));

                        // Only access innerText if cheap attribute checks haven't already found a match.
                        const text = (matchesRel || matchesAttrs) ? '' : (el.innerText || '').toLowerCase().trim();
                        const matchesText = matchesRel || matchesAttrs || terms.some(t =>
                            text === t || (text.length < 30 && text.includes(t))
                        );

                        if (!matchesText) return false;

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

                        return !isExcluded;
                    } catch (e) {
                        return false;
                    }
                });

                if (nextBtn) {
                    nextBtn.click();
                    return true;
                }
                return false;
            }, config.EXCLUDE_SELECTORS);
        } catch (e) {
            return false;
        }
    }));

    const found = results.includes(true);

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