async function handleInternalTabs(page, config) {
    if (!config.AUTO_OPEN_INTERNAL_TABS) return;

    // Parallelize frame evaluations to reduce round-trip latency from O(N) to O(1)
    const frames = page.frames();
    await Promise.all(frames.map(async (frame) => {
        try {
            await frame.evaluate((excludeSelectors) => {
                // Focus on common tab-like selectors but exclude generic ones if possible
                const selectors = '[role="tab"], .accordion-header, .tab-link, summary, [class*="tab-"], [id*="tab-"]';
                const tabs = Array.from(document.querySelectorAll(selectors));

                tabs.forEach(tab => {
                    try {
                        const rect = tab.getBoundingClientRect();
                        const isVisible = rect.width > 0 && rect.height > 0 &&
                                        rect.top >= 0 && rect.bottom <= (window.innerHeight || document.documentElement.clientHeight);

                        // Check if it's excluded by selector or by parent navigation tags
                        const isExcluded = (excludeSelectors && tab.closest(excludeSelectors)) ||
                                           tab.closest('nav') ||
                                           tab.closest('header') ||
                                           tab.closest('footer') ||
                                           tab.closest('aside') ||
                                           ['menuitem', 'option', 'combobox'].includes(tab.getAttribute('role')) ||
                                           tab.closest('[role="navigation"]') ||
                                           tab.closest('[role="menubar"]') ||
                                           tab.closest('[role="menu"]');

                        // Hardened check for navigation links (external or target-based)
                        const href = tab.getAttribute('href');
                        const isExternalLink = tab.tagName === 'A' && href && (
                            (!href.startsWith('#') && !href.startsWith('javascript:')) ||
                            tab.getAttribute('target')
                        );

                        // Check if it's already been clicked
                        const hasBeenClicked = tab.hasAttribute('data-autroll-opened');

                        if (isVisible && !hasBeenClicked && !isExcluded && !isExternalLink) {
                            tab.click();
                            tab.setAttribute('data-autroll-opened', 'true');
                        }
                    } catch (e) {
                        // Ignore individual tab errors
                    }
                });
            }, config.EXCLUDE_SELECTORS);
        } catch (e) {
            // Detached frame
        }
    }));
}
module.exports = { handleInternalTabs };