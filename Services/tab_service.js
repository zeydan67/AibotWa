async function handleInternalTabs(page, config) {
    if (!config.AUTO_OPEN_INTERNAL_TABS) return;

    // BOLT OPTIMIZATION: Parallelize frame evaluations to reduce round-trip latency from O(N) to O(1).
    await Promise.all(page.frames().map(async (frame) => {
        try {
            await frame.evaluate((excludeSelectors) => {
                // Refined selectors: Target interactive elements specifically
                const selectors = '[role="tab"], .accordion-header, .tab-link, summary, button[class*="tab-"], a[class*="tab-"], span[class*="tab-"], [role="button"][class*="tab-"], button[id*="tab-"], a[id*="tab-"], span[id*="tab-"], [role="button"][id*="tab-"]';
                const tabs = document.querySelectorAll(selectors);

                // BOLT OPTIMIZATION: Memoize repetitive checks to avoid redundant DOM/Style lookups
                const stickyCache = new Map();
                const navCache = new Map();
                let mainContentElement = null;
                let searchedMain = false;

                const getMainContent = () => {
                    if (searchedMain) return mainContentElement;
                    const mainContentSelectors = [
                        'main', '#main', '#content', '.main', '.content', 'article', '#main-content', '.post-body', '.topic-content',
                        '.ic-Layout-contentWrapper', '.module-content', '.course-content', '.entry-content', '#main-container', '.main-container'
                    ];
                    for (let i = 0; i < mainContentSelectors.length; i++) {
                        mainContentElement = document.querySelector(mainContentSelectors[i]);
                        if (mainContentElement) break;
                    }
                    searchedMain = true;
                    return mainContentElement;
                };

                const isStickyOrFixed = (el) => {
                    if (!el || el === document.body) return false;
                    if (stickyCache.has(el)) return stickyCache.get(el);
                    const style = window.getComputedStyle(el);
                    const isSticky = style.position === 'fixed' || style.position === 'sticky';
                    const result = isSticky || isStickyOrFixed(el.parentElement);
                    stickyCache.set(el, result);
                    return result;
                };

                const navKeywords = [
                    'nav', 'menu', 'sidebar', 'header', 'footer', 'toolbar', 'breadcrumb', 'manage', 'kelola',
                    'account', 'profile', 'settings', 'config', 'admin', 'help', 'search', 'notification',
                    'akun', 'profil', 'pengaturan', 'bantuan', 'cari', 'notifikasi', 'inbox', 'kalender', 'kursus',
                    'secondary-nav', 'global-nav', 'course-nav', 'top-nav', 'side-nav', 'main-nav', 'utility-nav', 'user-nav',
                    'dropdown', 'popover', 'modal', 'dialog', 'overlay', 'section-tabs', 'utama', 'navigasi', 'samping', 'bawah', 'atas',
                    'drawer', 'app-bar', 'navigation', 'path', 'route', 'v-navigation', 'v-toolbar'
                ];
                const navRoles = ['navigation', 'menubar', 'menu', 'banner', 'complementary', 'search'];
                const navTags = ['NAV', 'HEADER', 'FOOTER', 'ASIDE'];

                const isNavigational = (el) => {
                    if (!el || el === document.body) return false;
                    if (navCache.has(el)) return navCache.get(el);

                    const cls = typeof el.className === 'string' ? el.className.toLowerCase() : '';
                    const id = typeof el.id === 'string' ? el.id.toLowerCase() : '';
                    const role = (el.getAttribute('role') || '').toLowerCase();
                    const ariaLabel = (el.getAttribute('aria-label') || '').toLowerCase();
                    const title = (el.getAttribute('title') || '').toLowerCase();
                    const tagName = el.tagName;

                    const matchesKeyword = navKeywords.some(k =>
                        cls.includes(k) || id.includes(k) || ariaLabel.includes(k) || title.includes(k)
                    );

                    const hasPopup = el.getAttribute('aria-haspopup');
                    const isPopup = hasPopup && hasPopup !== 'false';

                    const result = matchesKeyword ||
                                   navRoles.includes(role) ||
                                   navTags.includes(tagName) ||
                                   isPopup ||
                                   isNavigational(el.parentElement);

                    navCache.set(el, result);
                    return result;
                };

                const isOutsideMainContent = (el) => {
                    const main = getMainContent();
                    if (!main) return false;
                    return !main.contains(el);
                };

                for (let i = 0; i < tabs.length; i++) {
                    const tab = tabs[i];
                    try {
                        const rect = tab.getBoundingClientRect();
                        // BOLT OPTIMIZATION: Ordering DOM property access (offsetWidth/Height/rect) before layout-triggering properties
                        const isVisible = rect.width > 0 && rect.height > 0 &&
                                        rect.top >= 0 && rect.bottom <= (window.innerHeight || document.documentElement.clientHeight);

                        if (!isVisible) return;

                        // Check if it's a management or global menu tab based on text and attributes
                        const text = (tab.innerText || '').toLowerCase().trim();
                        const ariaLabel = (tab.getAttribute('aria-label') || '').toLowerCase();
                        const title = (tab.getAttribute('title') || '').toLowerCase();

                        const forbiddenWords = [
                            'manage', 'kelola', 'admin', 'setting', 'pengaturan', 'akun', 'account', 'profile', 'profil',
                            'logout', 'keluar', 'home', 'dashboard', 'beranda', 'help', 'bantuan', 'search', 'cari',
                            'notifications', 'notifikasi', 'inbox', 'pesan', 'calendar', 'kalender', 'courses', 'kursus',
                            'groups', 'grup', 'history', 'riwayat', 'common', 'library', 'perpustakaan',
                            'modules', 'modul', 'grades', 'nilai', 'assignments', 'tugas', 'quizzes', 'kuis',
                            'discussions', 'diskusi', 'pages', 'halaman', 'files', 'berkas', 'syllabus', 'silabus',
                            'outcomes', 'hasil', 'announcements', 'pengumuman', 'people', 'orang',
                            'collaborations', 'kolaborasi', 'conferences', 'konferensi', 'rubrics', 'rubrik',
                            'tutup', 'close', 'cancel', 'batal', 'exit', 'course-home', 'keluar', 'kembali', 'return'
                        ];

                        const isManagementTab = forbiddenWords.some(word =>
                            text.includes(word) || ariaLabel.includes(word) || title.includes(word)
                        );

                        // Filter icon-only global menus that lack meaningful text or labels
                        const hasNoContent = text.length === 0 && ariaLabel.length === 0 && title.length === 0;

                        const isAlreadyOpen = tab.getAttribute('aria-expanded') === 'true' ||
                                              tab.classList.contains('active') ||
                                              tab.classList.contains('selected') ||
                                              (tab.tagName === 'DETAILS' && tab.open) ||
                                              (tab.parentElement && tab.parentElement.tagName === 'DETAILS' && tab.parentElement.open);

                        // Check if it's excluded by selector, by navigational context, by keyword, by sticky/fixed position, or being outside main content
                        const isExcluded = (excludeSelectors && tab.closest(excludeSelectors)) ||
                                           ['menuitem', 'option', 'combobox'].includes(tab.getAttribute('role')) ||
                                           tab.getAttribute('aria-haspopup') === 'true' ||
                                           isNavigational(tab) ||
                                           isManagementTab ||
                                           isStickyOrFixed(tab) ||
                                           isOutsideMainContent(tab) ||
                                           hasNoContent;

                        // Hardened check for navigation links (external or target-based)
                        const href = tab.getAttribute('href');
                        const isExternalLink = tab.tagName === 'A' && href && (
                            (!href.startsWith('#') && !href.startsWith('javascript:')) ||
                            tab.getAttribute('target')
                        );

                        // Check if it's already been clicked
                        const hasBeenClicked = tab.hasAttribute('data-autroll-opened');

                        if (!hasBeenClicked && !isExcluded && !isExternalLink && !isAlreadyOpen) {
                            tab.click();
                            tab.setAttribute('data-autroll-opened', 'true');
                        } else if (isAlreadyOpen) {
                            tab.setAttribute('data-autroll-opened', 'true');
                        }
                    } catch (e) {
                        // Ignore individual tab errors
                    }
                }
            }, config.EXCLUDE_SELECTORS);
        } catch (e) {
            // Detached frame
        }
    }));
}
module.exports = { handleInternalTabs };
