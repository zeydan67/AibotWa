async function handleNextPage(page, config) {
    if (!config.AUTO_CONTINUE_NEXT_PAGE) return false;

    let found = false;
    for (const frame of page.frames()) {
        try {
            found = await frame.evaluate((excludeSelectors) => {
                const terms = [
                    'next', 'selanjutnya', 'lanjut', 'berikutnya', 'halaman berikut', '>', '»',
                    'materi berikutnya', 'unit berikutnya', 'lanjutkan', 'selesai', 'finish',
                    'checkpoint', 'tugas berikutnya', 'kuis berikutnya'
                ];
                const elements = Array.from(document.querySelectorAll('a, button, [role="button"], span, div.next-btn, .forward-btn, .next-button, .btn-next'));

                const isStickyOrFixed = (el) => {
                    let current = el;
                    while (current && current !== document.body) {
                        const style = window.getComputedStyle(current);
                        if (style.position === 'fixed' || style.position === 'sticky') return true;
                        current = current.parentElement;
                    }
                    return false;
                };

                const nextBtn = elements.find(el => {
                    try {
                        const text = (el.innerText || '').toLowerCase().trim();
                        const ariaLabel = (el.getAttribute('aria-label') || '').toLowerCase();
                        const title = (el.getAttribute('title') || '').toLowerCase();
                        const rel = (el.getAttribute('rel') || '').toLowerCase();
                        const cls = typeof el.className === 'string' ? el.className.toLowerCase() : '';
                        const role = el.getAttribute('role') || '';

                        const matchesText = terms.some(t =>
                            text === t ||
                            (text.length < 30 && text.includes(t)) ||
                            ariaLabel.includes(t) ||
                            title.includes(t)
                        );

                        const matchesRel = rel === 'next' || cls.includes('next-button') || cls.includes('btn-next') || cls.includes('next-btn');
                        const isVisible = el.offsetWidth > 0 && el.offsetHeight > 0;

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

                        return (matchesText || matchesRel) && isVisible && !isExcluded;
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

            if (found) break;
        } catch (e) {}
    }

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
