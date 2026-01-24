async function handleInternalTabs(page, config) {
    if (!config.AUTO_OPEN_INTERNAL_TABS) return;

    for (const frame of page.frames()) {
        try {
            await frame.evaluate((excludeSelectors) => {
                const selectors = '[role="tab"], .accordion-header, .tab-link, summary, [class*="tab-"], [id*="tab-"]';
                const tabs = Array.from(document.querySelectorAll(selectors));

                tabs.forEach(tab => {
                    try {
                        const rect = tab.getBoundingClientRect();
                        const isVisible = rect.width > 0 && rect.height > 0 &&
                                        rect.top >= 0 && rect.bottom <= (window.innerHeight || document.documentElement.clientHeight);

                        // Check if it's excluded by selector
                        const isExcluded = excludeSelectors && tab.closest(excludeSelectors);

                        // Check if it's already been clicked
                        const hasBeenClicked = tab.hasAttribute('data-autroll-opened');

                        if (isVisible && !hasBeenClicked && !isExcluded) {
                            tab.click();
                            tab.setAttribute('data-autroll-opened', 'true');
                        }
                    } catch (e) {
                        // Ignore individual tab errors
                    }
                });
            }, config.EXCLUDE_SELECTORS);
        } catch (e) {
            // Detached frame or other frame-level error
        }
    }
}
module.exports = { handleInternalTabs };
