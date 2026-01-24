async function handleInternalTabs(page, config) {
    if (!config.AUTO_OPEN_INTERNAL_TABS) return;

    for (const frame of page.frames()) {
        try {
            await frame.evaluate((excludeSelectors) => {
                const selectors = '[role="tab"], .accordion-header, .tab-link, summary, [class*="tab-"], [id*="tab-"]';
                const tabs = Array.from(document.querySelectorAll(selectors));
                tabs.forEach(tab => {
                    const rect = tab.getBoundingClientRect();
                    const isVisible = rect.top >= 0 && rect.bottom <= window.innerHeight;
                    const isExcluded = excludeSelectors && tab.closest(excludeSelectors);

                    if (isVisible && !tab.hasAttribute('data-autroll-opened') && !isExcluded) {
                        tab.click();
                        tab.setAttribute('data-autroll-opened', 'true');
                    }
                });
            }, config.EXCLUDE_SELECTORS);
        } catch (e) {
            // Detached frame
        }
    }
}
module.exports = { handleInternalTabs };