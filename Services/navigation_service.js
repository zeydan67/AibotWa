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
                const elements = Array.from(document.querySelectorAll('a, button, [role="button"], span, div.next-btn, .forward-btn'));

                const nextBtn = elements.find(el => {
                    const text = (el.innerText || '').toLowerCase().trim();
                    const ariaLabel = (el.getAttribute('aria-label') || '').toLowerCase();
                    const title = (el.getAttribute('title') || '').toLowerCase();
                    const rel = (el.getAttribute('rel') || '').toLowerCase();
                    const cls = el.className.toString().toLowerCase();

                    const matchesText = terms.some(t =>
                        text === t ||
                        (text.length < 30 && text.includes(t)) ||
                        ariaLabel.includes(t) ||
                        title.includes(t)
                    );
                    const matchesRel = rel === 'next' || cls.includes('next-button') || cls.includes('btn-next');
                    const isVisible = el.offsetWidth > 0 && el.offsetHeight > 0;
                    const isExcluded = excludeSelectors && el.closest(excludeSelectors);

                    return (matchesText || matchesRel) && isVisible && !isExcluded;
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
            await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 }).catch(() => {});
        } catch (e) {}
        return true;
    }
    return false;
}
module.exports = { handleNextPage };