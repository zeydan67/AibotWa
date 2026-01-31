async function handleInternalTabs(page, config) {
    if (!config.AUTO_OPEN_INTERNAL_TABS) return;

    for (const frame of page.frames()) {
        try {
            await frame.evaluate((excludeSelectors) => {
                // Refined selectors: Target tabs, accordions, and interactive summary elements
                const selectors = '[role="tab"], .accordion-header, .tab-link, summary, [aria-expanded][role="button"], [class*="tab-"]:not(ul):not(ol):not(nav):not(header), [id*="tab-"]:not(ul):not(ol):not(nav):not(header)';
                const tabs = Array.from(document.querySelectorAll(selectors));

                const isStickyOrFixed = (el) => {
                    let current = el;
                    while (current && current !== document.body) {
                        const style = window.getComputedStyle(current);
                        if (style.position === 'fixed' || style.position === 'sticky') return true;
                        current = current.parentElement;
                    }
                    return false;
                };

                const isNavigational = (el) => {
                    const navKeywords = ['nav', 'menu', 'sidebar', 'header', 'footer', 'toolbar', 'breadcrumb', 'manage', 'kelola'];
                    const navRoles = ['navigation', 'menubar', 'menu', 'banner', 'complementary'];
                    const navTags = ['NAV', 'HEADER', 'FOOTER', 'ASIDE'];

                    let current = el;
                    while (current && current !== document.body) {
                        const cls = typeof current.className === 'string' ? current.className.toLowerCase() : '';
                        const id = typeof current.id === 'string' ? current.id.toLowerCase() : '';
                        const ariaLabel = (current.getAttribute('aria-label') || '').toLowerCase();
                        const title = (current.getAttribute('title') || '').toLowerCase();
                        const role = (current.getAttribute('role') || '').toLowerCase();
                        const tagName = current.tagName;

                        if (navKeywords.some(k => cls.includes(k) || id.includes(k) || ariaLabel.includes(k) || title.includes(k)) ||
                            navRoles.includes(role) ||
                            navTags.includes(tagName) ||
                            current.getAttribute('aria-haspopup') === 'true') {
                            return true;
                        }
                        current = current.parentElement;
                    }
                    return false;
                };

                tabs.forEach(tab => {
                    try {
                        const rect = tab.getBoundingClientRect();
                        const isVisible = rect.width > 0 && rect.height > 0 &&
                                        rect.top >= 0 && rect.bottom <= (window.innerHeight || document.documentElement.clientHeight);

                        // Check if it's a management or global menu tab based on text
                        const text = (tab.innerText || '').toLowerCase().trim();
                        const forbiddenWords = ['manage', 'kelola', 'admin', 'setting', 'settings', 'pengaturan', 'akun', 'account', 'profile', 'profil', 'logout', 'keluar', 'home', 'dashboard', 'beranda'];
                        const isManagementTab = forbiddenWords.some(word => text.includes(word));

                        // Check if it's excluded by selector, by navigational context, by keyword, or by sticky/fixed position
                        const isExcluded = (excludeSelectors && tab.closest(excludeSelectors)) ||
                                           ['menuitem', 'option', 'combobox'].includes(tab.getAttribute('role')) ||
                                           isNavigational(tab) ||
                                           isManagementTab ||
                                           isStickyOrFixed(tab);

                        // Hardened check for navigation links (external or target-based)
                        const href = tab.getAttribute('href');
                        const isExternalLink = tab.tagName === 'A' && href && (
                            (!href.startsWith('#') && !href.startsWith('javascript:')) ||
                            tab.getAttribute('target')
                        );

                        // Check if it's already been clicked
                        const hasBeenClicked = tab.hasAttribute('data-autroll-opened');

                        // Check if it's already expanded (to avoid closing it)
                        const isExpanded = tab.getAttribute('aria-expanded') === 'true' ||
                                         (tab.tagName === 'SUMMARY' && tab.parentElement.tagName === 'DETAILS' && tab.parentElement.open) ||
                                         tab.classList.contains('active') || tab.classList.contains('open');

                        if (isExpanded && !hasBeenClicked) {
                            tab.setAttribute('data-autroll-opened', 'true');
                        }

                        if (isVisible && !hasBeenClicked && !isExpanded && !isExcluded && !isExternalLink) {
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
    }
}
module.exports = { handleInternalTabs };
