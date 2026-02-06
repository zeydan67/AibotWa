async function handleInternalTabs(page, config) {
    if (!config.AUTO_OPEN_INTERNAL_TABS) return;

    // BOLT OPTIMIZATION: Parallelize frame evaluations to reduce round-trip latency from O(N) to O(1).
    await Promise.all(page.frames().map(async (frame) => {
        try {
            await frame.evaluate((excludeSelectors) => {
                // Refined selectors: Target interactive elements specifically
                const selectors = '[role="tab"], .accordion-header, .tab-link, summary, button[class*="tab-"], a[class*="tab-"], span[class*="tab-"], [role="button"][class*="tab-"], button[id*="tab-"], a[id*="tab-"], span[id*="tab-"], [role="button"][id*="tab-"]';
                const tabs = Array.from(document.querySelectorAll(selectors));

                // BOLT OPTIMIZATION: Memoize sticky/fixed check to avoid redundant getComputedStyle calls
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

                const isNavigational = (el) => {
                    const navKeywords = [
                        'nav', 'menu', 'sidebar', 'header', 'footer', 'toolbar', 'breadcrumb', 'manage', 'kelola',
                        'account', 'profile', 'settings', 'config', 'admin', 'help', 'search', 'notification',
                        'akun', 'profil', 'pengaturan', 'bantuan', 'cari', 'notifikasi', 'inbox', 'kalender', 'kursus',
                        'secondary-nav', 'global-nav', 'course-nav', 'top-nav', 'side-nav', 'main-nav', 'utility-nav', 'user-nav',
                        'dropdown', 'popover', 'modal', 'dialog', 'overlay', 'section-tabs', 'utama', 'navigasi', 'samping', 'bawah', 'atas',
                        'drawer', 'app-bar', 'navigation', 'path', 'route', 'v-navigation', 'v-toolbar',
                        'topbar', 'navbar', 'site-nav', 'app-header', 'global-header', 'user-menu', 'account-menu', 'v-menu'
                    ];
                    const navRoles = ['navigation', 'menubar', 'menu', 'banner', 'complementary', 'search'];
                    const navTags = ['NAV', 'HEADER', 'FOOTER', 'ASIDE'];

                    let current = el;
                    // HARDENED ANCESTOR SCAN: Traverse up to document.body to find any navigation context
                    while (current && current !== document.body) {
                        const cls = typeof current.className === 'string' ? current.className.toLowerCase() : '';
                        const id = typeof current.id === 'string' ? current.id.toLowerCase() : '';
                        const role = (current.getAttribute('role') || '').toLowerCase();
                        const ariaLabel = (current.getAttribute('aria-label') || '').toLowerCase();
                        const title = (current.getAttribute('title') || '').toLowerCase();
                        const tagName = current.tagName;

                        const matchesKeyword = navKeywords.some(k =>
                            cls.includes(k) || id.includes(k) || ariaLabel.includes(k) || title.includes(k)
                        );

                        const hasPopup = current.getAttribute('aria-haspopup');
                        const isPopup = hasPopup && hasPopup !== 'false';

                        if (matchesKeyword ||
                            navRoles.includes(role) ||
                            navTags.includes(tagName) ||
                            isPopup) {
                            return true;
                        }
                        current = current.parentElement;
                    }
                    return false;
                };

                const isOutsideMainContent = (el) => {
                    const mainContentSelectors = [
                        'main', '#main', '#content', '.main', '.content', 'article', '#main-content', '.post-body', '.topic-content',
                        '.ic-Layout-contentWrapper', '.module-content', '.course-content', '.entry-content', '#main-container', '.main-container',
                        '.ic-Layout-contentMain', '.app-content', '#app-content', '.main-wrapper', '#main-wrapper'
                    ];
                    let main = null;
                    for (const sel of mainContentSelectors) {
                        main = document.querySelector(sel);
                        if (main) break;
                    }
                    if (!main) return false;
                    return !main.contains(el);
                };

                tabs.forEach(tab => {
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

                        const hasPopup = tab.getAttribute('aria-haspopup');
                        const isPopup = hasPopup && hasPopup !== 'false';

                        // Check if it's excluded by selector, by navigational context, by keyword, by sticky/fixed position, or being outside main content
                        const isExcluded = (excludeSelectors && tab.closest(excludeSelectors)) ||
                                           ['menuitem', 'option', 'combobox'].includes(tab.getAttribute('role')) ||
                                           isPopup ||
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
                });
            }, config.EXCLUDE_SELECTORS);
        } catch (e) {
            // Detached frame
        }
    }));
}
module.exports = { handleInternalTabs };
