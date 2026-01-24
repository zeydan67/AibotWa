async function handleInternalTabs(page, config) {
    if (!config.AUTO_OPEN_INTERNAL_TABS) return;

    await page.evaluate((excludeSelectors) => {
        const selectors = '[role="tab"], .accordion-header, .tab-link, summary, [class*="tab-"]:not([class*="nav"]):not([class*="menu"]), [id*="tab-"]:not([id*="nav"]):not([id*="menu"])';
        const tabs = Array.from(document.querySelectorAll(selectors));

        tabs.forEach(tab => {
            const rect = tab.getBoundingClientRect();
            const isVisible = rect.top >= 0 && rect.bottom <= (window.innerHeight || document.documentElement.clientHeight);
            const isExcluded = excludeSelectors && tab.closest(excludeSelectors);

            // Additional check to avoid common navigation/menu elements
            const hasPopup = tab.getAttribute('aria-haspopup') === 'true';
            const isNavLink = tab.tagName === 'A' && (tab.getAttribute('href') && !tab.getAttribute('href').startsWith('#') && !tab.getAttribute('href').startsWith('javascript'));

            if (isVisible && !tab.hasAttribute('data-autroll-opened') && !isExcluded && !hasPopup && !isNavLink) {
                tab.click();
                tab.setAttribute('data-autroll-opened', 'true');
            }
        });
    }, config.EXCLUDE_SELECTORS);
}
module.exports = { handleInternalTabs };