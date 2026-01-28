async function handleInternalTabs(page, config) {
    if (!config.AUTO_OPEN_INTERNAL_TABS) return;

    // Parallelize frame evaluation to improve performance
    const frames = page.frames();
    await Promise.all(frames.map(async (frame) => {
        try {
            await frame.evaluate((excludeSelectors) => {
                // Focus on common tab-like selectors but avoid broad matches for lists or nav containers
                const selectors = '[role="tab"], .accordion-header, .tab-link, summary, [class*="tab-"]:not(ul):not(ol):not(nav):not(header), [id*="tab-"]:not(ul):not(ol):not(nav):not(header)';
                const tabs = Array.from(document.querySelectorAll(selectors));

                // Use memoization to avoid redundant getComputedStyle calls (expensive reflows)
                const stickyFixedCache = new Map();
                const isStickyOrFixed = (el) => {
                    if (!el || el === document.body) return false;
                    if (stickyFixedCache.has(el)) return stickyFixedCache.get(el);

                    const style = window.getComputedStyle(el);
                    const isSelfSticky = style.position === 'fixed' || style.position === 'sticky';
                    const result = isSelfSticky || isStickyOrFixed(el.parentElement);

                    stickyFixedCache.set(el, result);
                    return result;
                };

                tabs.forEach(tab => {
                    try {
                        const rect = tab.getBoundingClientRect();
                        const isVisible = rect.width > 0 && rect.height > 0 &&
                                        rect.top >= 0 && rect.bottom <= (window.innerHeight || document.documentElement.clientHeight);

                        // Exclude if inside a menu-like list (ul/ol with nav or menu in class/id)
                        const listNav = tab.closest('ul, ol');
                        const isInsideListNav = listNav && (
                            (listNav.className && typeof listNav.className === 'string' && (listNav.className.toLowerCase().includes('nav') || listNav.className.toLowerCase().includes('menu'))) ||
                            (listNav.id && typeof listNav.id === 'string' && (listNav.id.toLowerCase().includes('nav') || listNav.id.toLowerCase().includes('menu')))
                        );

                        // Exclude global account/navigation keywords
                        const text = (tab.innerText || '').toLowerCase().trim();
                        const globalKeywords = ['log out', 'logout', 'sign out', 'settings', 'profile', 'help', 'about', 'contact', 'home'];
                        const isGlobalKeyword = globalKeywords.some(kw => text.includes(kw));

                        // Check if it's excluded by selector, by parent navigation tags, or by sticky/fixed position
                        const isExcluded = (excludeSelectors && tab.closest(excludeSelectors)) ||
                                           tab.closest('nav') ||
                                           tab.closest('header') ||
                                           tab.closest('footer') ||
                                           tab.closest('aside') ||
                                           ['menuitem', 'option', 'combobox'].includes(tab.getAttribute('role')) ||
                                           tab.closest('[role="navigation"]') ||
                                           tab.closest('[role="menubar"]') ||
                                           tab.closest('[role="menu"]') ||
                                           tab.getAttribute('aria-haspopup') === 'true' ||
                                           isInsideListNav ||
                                           isStickyOrFixed(tab) ||
                                           isGlobalKeyword;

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
            // Silently handle detached frames or evaluation errors
        }
    }));
}
module.exports = { handleInternalTabs };