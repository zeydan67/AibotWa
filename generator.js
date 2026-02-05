const fs = require('fs');
const path = require('path');

const folders = ['Config', 'Services', 'Shortcut'];
const files = {};

files['Config/features_config.py'] = `# Configuration for Autroll Tools
# Edit ini untuk mengatur fitur

# Scroll Settings
SCROLL_SPEED = 80
SCROLL_DELAY = 1.2
AUTO_SCROLL_ENABLED = True

# Video Settings
AUTO_PLAY_VIDEO = True
VIDEO_WAIT_FINISH = True
FORCE_FULLSCREEN_VIDEO = True

# Tab Settings
AUTO_OPEN_INTERNAL_TABS = True
EXCLUDE_SELECTORS = '.v-toolbar, .v-navigation-drawer, .header, .navbar, [role="banner"], [role="navigation"], .course-header, .v-app-bar, .v-footer, .v-tabs-bar, .ic-app-header, #left-side, .navigation, .sidebar, .v-list, .menu-content, .nav-menu, .v-navigation-drawer__content, .v-breadcrumbs, #breadcrumbs, .ic-app-nav-menu, .ic-app-header__secondary, .v-menu__content, [role="menubar"], [role="menu"], [class*="manage"], [id*="manage"], [class*="kelola"], [id*="kelola"], [aria-haspopup], [class*="nav-"], [class*="menu-"], [id*="nav-"], [id*="menu-"], .v-list-item, .v-btn--icon, [aria-label*="manage"], [aria-label*="kelola"], [title*="manage"], [title*="kelola"], [aria-label*="menu"], [title*="menu"], .ic-app-header__main-navigation, .ic-app-course-menu, #primary_nav_with_icons, .global-nav, .side-nav, [aria-label*="account"], [title*="account"], [aria-label*="profile"], [title*="profile"], .dropdown, .modal, .dialog, .overlay, .popover, .tooltip, .v-tooltip__content, .v-dialog__content, .v-overlay__content, [role="dialog"], [role="alertdialog"], [role="tooltip"], [role="listbox"], [class*="user-"], [id*="user-"], [class*="account-"], [id*="account-"], [class*="profile-"], [id*="profile-"], [aria-label*="user"], [title*="user"], #section-tabs, .section-tabs, .ic-app-header__main-navigation, .navigation-details, #right-side, .cr-nav, .menu-nav, .breadcrumb'

# Navigation Settings
AUTO_CONTINUE_NEXT_PAGE = True
SKIP_SURVEYS = True
`;

files['Config/ui_config.js'] = `module.exports = {
    colors: {
        primary: '#00ccff',
        success: '#00ff00',
        error: '#ff0000',
        warning: '#ffff00',
        info: '#ffffff'
    },
    banners: {
        main: "AUTROLL PRO - AUTO SCROLL TOOLS"
    }
};`;

files['Services/browser_service.js'] = `const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const path = require('path');
const os = require('os');
const utils = require('./utils');

class BrowserService {
    static async launchWithRemoteDebugging(browserPath, url) {
        if (browserPath !== 'ATTACH') {
            const browserName = path.basename(browserPath);
            console.log("Peringatan: Pastikan " + browserName + " sudah ditutup sebelum memulai.");

            const userDataDir = path.join(os.tmpdir(), 'autroll_profile');
            const args = [
                '--remote-debugging-port=9222',
                '--user-data-dir=' + userDataDir,
                url
            ];

            const child = spawn(browserPath, args, {
                detached: true,
                stdio: 'ignore'
            });
            child.unref();
        } else {
            console.log("Mencoba menyambung ke browser yang sudah terbuka di port 9222...");
        }

        console.log("Menghubungkan ke browser...");
        for (let i = 0; i < 15; i++) {
            try {
                const browser = await puppeteer.connect({
                    browserURL: 'http://localhost:9222',
                    defaultViewport: null
                });
                console.log("Berhasil Terhubung!");
                return browser;
            } catch (e) {
                await utils.sleep(2000);
                process.stdout.write(".");
            }
        }
        return null;
    }
}
module.exports = BrowserService;`;

files['Services/scroll_service.js'] = `async function scrollStep(page, config) {
    if (!config.AUTO_SCROLL_ENABLED) return { reachedBottom: false, isFinal: false };

    // BOLT OPTIMIZATION: Parallelize frame evaluations and consolidate checks (isSignificant, reachedBottom, isFinal)
    // to reduce round-trip latency from O(N*M) to O(1). This is crucial for multi-frame environments like Netacad.
    const results = await Promise.all(page.frames().map(async (frame) => {
        try {
            return await frame.evaluate((distance) => {
                // 1. Terminal state check (isFinal) - catching terminal state in any frame
                const finalTerms = ['networking basics course final exam', 'final exam', 'ujian akhir kursus', 'course completed', 'congratulations', 'certificate of completion'];
                const bodyText = document.body.innerText.toLowerCase();
                const titleText = document.title.toLowerCase();
                const isFinal = finalTerms.some(term => bodyText.includes(term) || titleText.includes(term));

                // 2. Significance check - skip insignificant iframes to save processing
                const isSignificant = (window.innerWidth * window.innerHeight) > (window.screen.width * window.screen.height * 0.1);
                const isMainFrame = window.self === window.top;

                if (!isSignificant && !isMainFrame) return { reachedBottom: true, isFinal };

                // 3. Scroll logic
                let reachedBottom = true;
                const scrollers = [];
                // BOLT OPTIMIZATION: Use getElementsByTagName for faster DOM traversal than querySelectorAll
                const divs = document.getElementsByTagName('div');
                for (let i = 0; i < divs.length; i++) {
                    const el = divs[i];
                    if (el.scrollHeight > el.clientHeight) scrollers.push(el);
                }

                if (document.documentElement.scrollHeight > document.documentElement.clientHeight) scrollers.push(document.documentElement);
                if (document.body.scrollHeight > document.body.clientHeight) scrollers.push(document.body);

                if (scrollers.length > 0) {
                    scrollers.forEach(el => {
                        if (el === document.documentElement || el === document.body) {
                            window.scrollBy(0, distance);
                            if ((window.innerHeight + window.pageYOffset) < (document.documentElement.scrollHeight - 2)) {
                                reachedBottom = false;
                            }
                        } else {
                            el.scrollTop += distance;
                            if (el.scrollTop + el.clientHeight < el.scrollHeight - 2) {
                                reachedBottom = false;
                            }
                        }
                    });
                }
                return { reachedBottom, isFinal };
            }, config.SCROLL_SPEED || 100);
        } catch (e) {
            // Silently handle detached frames
            return { reachedBottom: true, isFinal: false };
        }
    }));

    const reachedBottom = results.every(r => r.reachedBottom);
    const isFinal = results.some(r => r.isFinal);

    await new Promise(r => setTimeout(r, (config.SCROLL_DELAY || 1) * 1000));
    return { reachedBottom, isFinal };
}
module.exports = { scrollStep };`;

files['Services/video_service.js'] = `const utils = require('./utils');
async function handleVideos(page, config) {
    if (!config.AUTO_PLAY_VIDEO) return;

    for (const frame of page.frames()) {
        try {
            const videoData = await frame.evaluate((excludeSelectors) => {
                const vids = Array.from(document.querySelectorAll('video, iframe[src*="youtube"], iframe[src*="vimeo"], iframe[src*="dailymotion"], [class*="player"]'));
                return vids.map((v, i) => {
                    const rect = v.getBoundingClientRect();
                    const isVisible = rect.top >= 0 && rect.bottom <= (window.innerHeight || document.documentElement.clientHeight);
                    const isExcluded = excludeSelectors && v.closest(excludeSelectors);
                    return { index: i, isVisible: isVisible && !isExcluded, tagName: v.tagName };
                });
            }, config.EXCLUDE_SELECTORS);

            for (const vid of videoData) {
                if (vid.isVisible) {
                    console.log("[!] Video terdeteksi. Memproses...");
                    await frame.evaluate(async (index, forceFS) => {
                        const elements = document.querySelectorAll('video, iframe[src*="youtube"], iframe[src*="vimeo"], iframe[src*="dailymotion"], [class*="player"]');
                        const el = elements[index];
                        if (el.tagName === 'VIDEO') {
                            await el.play().catch(() => {});
                            if (forceFS && el.requestFullscreen) el.requestFullscreen().catch(() => {});
                        } else {
                            el.scrollIntoView();
                            el.focus();
                        }
                    }, vid.index, config.FORCE_FULLSCREEN_VIDEO);

                    if (config.VIDEO_WAIT_FINISH) {
                        console.log("[i] Memeriksa status video...");
                        const isFinished = await frame.evaluate(async (index) => {
                            const elements = document.querySelectorAll('video, iframe[src*="youtube"], iframe[src*="vimeo"], iframe[src*="dailymotion"], [class*="player"]');
                            const el = elements[index];
                            if (el.tagName === 'VIDEO') {
                                if (el.ended) return true;
                                if (el.paused && el.currentTime > 0) return true;
                                return false;
                            }
                            return true;
                        }, vid.index);

                        if (!isFinished) {
                            console.log("[i] Video sedang diputar. Melanjutkan pemeriksaan lain...");
                            await utils.sleep(2000);
                            return;
                        }

                        await frame.evaluate(() => {
                            if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
                        }).catch(() => {});
                    }
                }
            }
        } catch (e) {}
    }
}
module.exports = { handleVideos };`;

files['Services/tab_service.js'] = `async function handleInternalTabs(page, config) {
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
                    let current = el;
                    while (current && current !== document.body) {
                        if (stickyCache.has(current)) return stickyCache.get(current);
                        const style = window.getComputedStyle(current);
                        const isSticky = style.position === 'fixed' || style.position === 'sticky';
                        if (isSticky) {
                            stickyCache.set(current, true);
                            return true;
                        }
                        current = current.parentElement;
                    }
                    if (el) stickyCache.set(el, false);
                    return false;
                };

                const isNavigational = (el) => {
                    const navKeywords = [
                        'nav', 'menu', 'sidebar', 'header', 'footer', 'toolbar', 'breadcrumb', 'manage', 'kelola',
                        'account', 'profile', 'settings', 'config', 'admin', 'help', 'search', 'notification',
                        'akun', 'profil', 'pengaturan', 'bantuan', 'cari', 'notifikasi', 'inbox', 'kalender', 'kursus',
                        'secondary-nav', 'global-nav', 'course-nav', 'top-nav', 'side-nav', 'main-nav', 'utility-nav', 'user-nav',
                        'dropdown', 'popover', 'modal', 'dialog', 'overlay', 'section-tabs', 'utama', 'navigasi', 'samping', 'bawah', 'atas'
                    ];
                    const navRoles = ['navigation', 'menubar', 'menu', 'banner', 'complementary', 'search'];
                    const navTags = ['NAV', 'HEADER', 'FOOTER', 'ASIDE'];

                    let current = el;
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
                    const mainContentSelectors = ['main', '#main', '#content', '.main', '.content', 'article', '#main-content', '.post-body', '.topic-content'];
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
                        const isVisible = rect.width > 0 && rect.height > 0 &&
                                        rect.top >= 0 && rect.bottom <= (window.innerHeight || document.documentElement.clientHeight);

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
                            'tutup', 'close', 'cancel', 'batal', 'exit'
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

                        if (isVisible && !hasBeenClicked && !isExcluded && !isExternalLink && !isAlreadyOpen) {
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
module.exports = { handleInternalTabs };`;

files['Services/navigation_service.js'] = `async function handleNextPage(page, config) {
    if (!config.AUTO_CONTINUE_NEXT_PAGE) return false;

    // BOLT OPTIMIZATION: Parallelize frame evaluations to reduce round-trip latency from O(N) to O(1).
    const results = await Promise.all(page.frames().map(async (frame) => {
        try {
            return await frame.evaluate((excludeSelectors) => {
                const terms = [
                    'next', 'selanjutnya', 'lanjut', 'berikutnya', 'halaman berikut', '>', '»',
                    'materi berikutnya', 'unit berikutnya', 'lanjutkan', 'selesai', 'finish',
                    'checkpoint', 'tugas berikutnya', 'kuis berikutnya'
                ];
                // BOLT OPTIMIZATION: Use NodeList directly and manual loop for maximum performance
                const elements = document.querySelectorAll('a, button, [role="button"], span, .next-btn, .forward-btn, .next-button, .btn-next');

                // BOLT OPTIMIZATION: Memoize sticky/fixed check to avoid redundant getComputedStyle calls
                const stickyCache = new Map();
                const isStickyOrFixed = (el) => {
                    let current = el;
                    while (current && current !== document.body) {
                        if (stickyCache.has(current)) return stickyCache.get(current);
                        const style = window.getComputedStyle(current);
                        const isSticky = style.position === 'fixed' || style.position === 'sticky';
                        if (isSticky) {
                            stickyCache.set(current, true);
                            return true;
                        }
                        current = current.parentElement;
                    }
                    if (el) stickyCache.set(el, false);
                    return false;
                };

                for (let i = 0; i < elements.length; i++) {
                    const el = elements[i];
                    try {
                        // BOLT OPTIMIZATION: Visibility check first to avoid expensive attribute/text lookups
                        const isVisible = el.offsetWidth > 0 && el.offsetHeight > 0;
                        if (!isVisible) continue;

                        const rel = (el.getAttribute('rel') || '').toLowerCase();
                        const cls = typeof el.className === 'string' ? el.className.toLowerCase() : '';
                        const matchesRel = rel === 'next' || cls.includes('next-button') || cls.includes('btn-next') || cls.includes('next-btn');

                        const ariaLabel = (el.getAttribute('aria-label') || '').toLowerCase();
                        const title = (el.getAttribute('title') || '').toLowerCase();

                        // BOLT OPTIMIZATION: Hierarchical text check - only access innerText if other attributes don't match
                        let isMatch = matchesRel || terms.some(t => ariaLabel.includes(t) || title.includes(t));
                        if (!isMatch) {
                            const text = (el.innerText || '').toLowerCase().trim();
                            isMatch = terms.some(t => text === t || (text.length < 30 && text.includes(t)));
                        }

                        if (!isMatch) continue;

                        const role = el.getAttribute('role') || '';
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

                        if (!isExcluded) {
                            el.click();
                            return true;
                        }
                    } catch (e) {
                        continue;
                    }
                }
                return false;
            }, config.EXCLUDE_SELECTORS);
        } catch (e) {
            return false;
        }
    }));

    const found = results.some(r => r);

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
module.exports = { handleNextPage };`;

files['Services/utils.js'] = `module.exports = {
    sleep: (ms) => new Promise(r => setTimeout(r, ms)),
    parsePyConfig: (content) => {
        const config = {};
        content.split('\\n').forEach(line => {
            if (line.trim() && !line.startsWith('#') && line.includes('=')) {
                const parts = line.split('=');
                const key = parts[0].trim();
                const value = parts.slice(1).join('=').trim();
                if (value === 'True') config[key] = true;
                else if (value === 'False') config[key] = false;
                else if (!isNaN(value)) config[key] = Number(value);
                else config[key] = value.replace(/['"]/g, '');
            }
        });
        return config;
    }
};`;

files['main.js'] = `const fs = require('fs');
const path = require('path');
const chalk = require('chalk');
const inquirer = require('inquirer');
const readline = require('readline');
const { execSync } = require('child_process');
const BrowserService = require('./Services/browser_service');
const scrollService = require('./Services/scroll_service');
const videoService = require('./Services/video_service');
const tabService = require('./Services/tab_service');
const navService = require('./Services/navigation_service');
const utils = require('./Services/utils');
const uiConfig = require('./Config/ui_config');

let isPaused = false;
let shouldExit = false;

function checkAdmin() {
    try {
        execSync('net session', { stdio: 'ignore' });
        return true;
    } catch (e) {
        return false;
    }
}

async function main() {
    console.clear();
    console.log(chalk.hex(uiConfig.colors.primary).bold("\\n========================================"));
    console.log(chalk.hex(uiConfig.colors.primary).bold("      " + uiConfig.banners.main));
    console.log(chalk.hex(uiConfig.colors.primary).bold("========================================\\n"));

    if (!checkAdmin()) {
        console.log(chalk.red.bold("[!] PERINGATAN: Jalankan CMD/Powershell sebagai ADMINISTRATOR agar tools jalan sempurna!\\n"));
    }

    const pyConfigPath = path.join(__dirname, 'Config', 'features_config.py');
    const config = utils.parsePyConfig(fs.readFileSync(pyConfigPath, 'utf8'));

    const { bc } = await inquirer.prompt([{
        type: 'list',
        name: 'bc',
        message: 'Pilih Browser:',
        choices: ['Chrome', 'Edge', 'Brave', 'Already Open (Port 9222)', 'Custom Path']
    }]);

    let exe = '';
    const pf = process.env.PROGRAMFILES || 'C:\\\\Program Files';
    const pf86 = process.env['PROGRAMFILES(X86)'] || 'C:\\\\Program Files (x86)';

    if (bc === 'Already Open (Port 9222)') {
        exe = 'ATTACH';
    } else if (bc === 'Custom Path') {
        const { customPath } = await inquirer.prompt([{ type: 'input', name: 'customPath', message: 'Masukkan Path Browser Executable:' }]);
        exe = customPath;
    } else if (bc === 'Chrome') {
        exe = path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe');
    } else if (bc === 'Edge') {
        exe = path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe');
    } else if (bc === 'Brave') {
        exe = path.join(pf, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe');
    }

    const { url } = await inquirer.prompt([{ type: 'input', name: 'url', message: 'Masukkan URL Website:', default: 'https://www.google.com' }]);

    const browser = await BrowserService.launchWithRemoteDebugging(exe, url);
    if (!browser) {
        console.log(chalk.red("\\n[!] Gagal terhubung. Pastikan browser sudah ditutup total sebelum menjalankan tools."));
        return;
    }

    const page = (await browser.pages())[0];

    console.log(chalk.yellow("\\n[i] Browser terdeteksi dan siap."));
    const { startConfirm } = await inquirer.prompt([{ type: 'confirm', name: 'startConfirm', message: 'Tools siap dimulai. Jalankan sekarang?', default: true }]);

    if (!startConfirm) {
        console.log(chalk.blue("Dibatalkan oleh pengguna."));
        return;
    }

    readline.emitKeypressEvents(process.stdin);
    if (process.stdin.isTTY) process.stdin.setRawMode(true);

    const showStatus = () => {
        console.log(chalk.cyan(\`\\n[STATUS] PAUSE: \${isPaused ? 'YES' : 'NO'} | SCROLL: \${config.AUTO_SCROLL_ENABLED ? 'ON' : 'OFF'} | TABS: \${config.AUTO_OPEN_INTERNAL_TABS ? 'ON' : 'OFF'} | VIDEO: \${config.AUTO_PLAY_VIDEO ? 'ON' : 'OFF'}\`));
    };

    process.stdin.on('keypress', (str, key) => {
        if (key.name === 'p') {
            isPaused = !isPaused;
            console.log(isPaused ? chalk.yellow("\\n[PAUSED] Tools dihentikan sementara.") : chalk.green("\\n[RESUMED] Melanjutkan pekerjaan..."));
            showStatus();
        } else if (key.name === 's') {
            config.AUTO_SCROLL_ENABLED = !config.AUTO_SCROLL_ENABLED;
            console.log(chalk.magenta(\`\\n[TOGGLE] Auto Scroll: \${config.AUTO_SCROLL_ENABLED ? 'ENABLED' : 'DISABLED'}\`));
            showStatus();
        } else if (key.name === 'v') {
            config.AUTO_PLAY_VIDEO = !config.AUTO_PLAY_VIDEO;
            console.log(chalk.magenta(\`\\n[TOGGLE] Auto Video: \${config.AUTO_PLAY_VIDEO ? 'ENABLED' : 'DISABLED'}\`));
            showStatus();
        } else if (key.name === 't') {
            config.AUTO_OPEN_INTERNAL_TABS = !config.AUTO_OPEN_INTERNAL_TABS;
            console.log(chalk.magenta(\`\\n[TOGGLE] Auto Tabs: \${config.AUTO_OPEN_INTERNAL_TABS ? 'ENABLED' : 'DISABLED'}\`));
            showStatus();
        } else if (key.name === 'q' || (key.ctrl && key.name === 'c')) {
            shouldExit = true;
            console.log(chalk.red("\\n[EXIT] Mengakhiri sesi tools..."));
            process.exit();
        }
    });

    console.log(chalk.green.bold("\\n[RUNNING] Autroll sedang berjalan!"));
    console.log(chalk.cyan("KONTROL: P (Pause) | S (Scroll) | V (Video) | T (Tabs) | Q (Quit)\\n"));
    showStatus();

    while (!shouldExit) {
        if (!isPaused) {
            try {
                if (page.isClosed()) {
                    console.log(chalk.red("\\n[!] Browser atau halaman ditutup."));
                    break;
                }

                // Interaction Services with their own internal error handling
                await videoService.handleVideos(page, config);
                await tabService.handleInternalTabs(page, config);

                // BOLT OPTIMIZATION: scrollStep now returns both reachedBottom and isFinal in one call
                // across all frames, saving an extra round-trip and increasing detection accuracy.
                const { reachedBottom, isFinal } = await scrollService.scrollStep(page, config);

                if (isFinal) {
                    console.log(chalk.green.bold("\\n[SUCCESS] Target tercapai (Final Exam Selesai). Tools berhenti otomatis."));
                    break;
                }

                if (reachedBottom) {
                    let moved = await navService.handleNextPage(page, config);

                    if (!moved) {
                        await utils.sleep(2000);
                        moved = await navService.handleNextPage(page, config);
                    }

                    if (!moved) {
                        console.log(chalk.blue("\\n[i] Halaman terakhir tercapai atau tombol next tidak ditemukan."));
                        break;
                    }
                    await utils.sleep(3000);
                }
            } catch (err) {
                // Silently handle context destruction or detachment, only log significant errors
                if (!err.message.includes('Execution context was destroyed') && !err.message.includes('detached')) {
                    console.log(chalk.red("\\n[!] Terjadi error: " + err.message));
                }
                await utils.sleep(2000);
            }
        } else {
            await utils.sleep(1000);
        }
    }

    console.log(chalk.hex(uiConfig.colors.success).bold("\\nSesi selesai. Browser tetap terbuka for Anda."));
}

main().catch(console.error);`;

files['ErrorFix.md'] = `# Panduan Perbaikan Error (Full Fix)

1. **Browser Langsung Tertutup Otomatis**:
   - FIX: Pastikan Anda menutup browser (Chrome/Edge/Brave) secara total melalui Task Manager sebelum menjalankan 'Run.bat'.

2. **Fitur Tidak Berjalan/Kedetek**:
   - FIX: Jalankan CMD atau Powershell sebagai **ADMINISTRATOR**.

3. **Gagal Connect (Timeout)**:
   - FIX: Pastikan tidak ada firewall yang memblokir port 9222.
`;

files['StepInstall.md'] = `# Panduan Instalasi & Penggunaan (Step by Step)

1. **Install Node.js** (v16+).
2. Jalankan: \`npm install\`
3. Klik kanan 'Run.bat' -> Run as Administrator.
4. **KONTROL KEYBOARD**:
   - **P**: Pause / Resume All
   - **S**: Toggle Auto Scroll
   - **V**: Toggle Auto Video
   - **T**: Toggle Auto Tabs
   - **Q**: Exit / Berhenti
`;

files['Run.bat'] = `@echo off\ntitle Autroll Pro Launcher\nnode main.js\npause`;

files['Shortcut/CreateShortcut.vbs'] = `Set oFSO = CreateObject("Scripting.FileSystemObject")
sScriptDir = oFSO.GetParentFolderName(WScript.ScriptFullName)
sBaseDir = oFSO.GetParentFolderName(sScriptDir)

Set oWS = WScript.CreateObject("WScript.Shell")
sLinkFile = sBaseDir & "\\\\Autroll.lnk"
Set oLink = oWS.CreateShortcut(sLinkFile)
oLink.TargetPath = sBaseDir & "\\\\Run.bat"
oLink.WorkingDirectory = sBaseDir
oLink.Save

' Create on Desktop too
sDesktopLink = oWS.SpecialFolders("Desktop") & "\\\\Autroll Pro.lnk"
Set oLinkD = oWS.CreateShortcut(sDesktopLink)
oLinkD.TargetPath = sBaseDir & "\\\\Run.bat"
oLinkD.WorkingDirectory = sBaseDir
oLinkD.Save`;

files['package.json'] = `{
  "name": "autroll-pro",
  "version": "1.1.0",
  "dependencies": {
    "puppeteer-core": "^21.0.0",
    "chalk": "^4.1.2",
    "inquirer": "^8.2.4"
  }
}`;

async function generate() {
    console.log("Memulai pembuatan folder...");
    folders.forEach(f => { if (!fs.existsSync(f)) fs.mkdirSync(f); });
    console.log("Menulis file-file codingan...");
    for (const f in files) fs.writeFileSync(f, files[f]);
    console.log("Tools Autroll Pro Berhasil Dibuat Sempurna!");
}
generate();
