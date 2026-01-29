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
EXCLUDE_SELECTORS = '.v-toolbar, .v-navigation-drawer, .header, .navbar, [role="banner"], [role="navigation"], .course-header, .v-app-bar, .v-footer, .v-tabs-bar, .ic-app-header, #left-side, .navigation, .sidebar, .v-list, .menu-content, .nav-menu, .v-navigation-drawer__content, .v-breadcrumbs, #breadcrumbs, .ic-app-nav-menu, .ic-app-header__secondary, .v-menu__content, [role="menubar"], [role="menu"], [class*="manage"], [id*="manage"], [class*="kelola"], [id*="kelola"], [aria-haspopup="true"]'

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

            // BOLT SECURITY FIX: Use spawn with argument array instead of exec with string concatenation
            // to prevent command injection via browserPath or url parameters.
            const args = [
                '--remote-debugging-port=9222',
                '--user-data-dir=' + userDataDir,
                url
            ];

            const browserProcess = spawn(browserPath, args, {
                detached: true,
                stdio: 'ignore'
            });

            browserProcess.unref();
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
    if (!config.AUTO_SCROLL_ENABLED) return false;

    // BOLT OPTIMIZATION: Parallelize all frame evaluations and combine significance check with scroll logic.
    // This reduces round-trip latency from O(N) to O(1) and minimizes total evaluate calls per frame.
    const results = await Promise.all(page.frames().map(async (frame) => {
        try {
            return await frame.evaluate((distance, isMain) => {
                // Check if frame is significant (takes up > 10% of screen) or is the main frame
                const isSignificant = (window.innerWidth * window.innerHeight) > (window.screen.width * window.screen.height * 0.1);
                if (!isSignificant && !isMain) return true; // Treat insignificant frames as "bottom" so they don't block

                const scrollers = [document.documentElement, document.body];
                const divs = document.getElementsByTagName('div');
                for (let i = 0; i < divs.length; i++) {
                    if (divs[i].scrollHeight > divs[i].clientHeight) scrollers.push(divs[i]);
                }

                if (scrollers.length > 0) {
                    let reachedEnd = true;
                    for (const el of scrollers) {
                        if (el === document.documentElement || el === document.body) {
                            window.scrollBy(0, distance);
                            if ((window.innerHeight + window.pageYOffset) < (document.documentElement.scrollHeight - 2)) {
                                reachedEnd = false;
                            }
                        } else {
                            el.scrollTop += distance;
                            if (el.scrollTop + el.clientHeight < el.scrollHeight - 2) {
                                reachedEnd = false;
                            }
                        }
                    }
                    return reachedEnd;
                }
                return true;
            }, config.SCROLL_SPEED || 100, frame === page.mainFrame());
        } catch (e) {
            return true; // Ignore errors from detached frames
        }
    }));

    const isBottom = results.every(r => r === true);
    await new Promise(r => setTimeout(r, (config.SCROLL_DELAY || 1) * 1000));
    return isBottom;
}
module.exports = { scrollStep };`;

files['Services/video_service.js'] = `const utils = require('./utils');
async function handleVideos(page, config) {
    if (!config.AUTO_PLAY_VIDEO) return;

    // BOLT OPTIMIZATION: Parallelize frame evaluations to reduce round-trip latency from O(N) to O(1).
    await Promise.all(page.frames().map(async (frame) => {
        try {
            // BOLT OPTIMIZATION: Combine detection and initial playback into a single evaluate call.
            const playbackResults = await frame.evaluate(async (excludeSelectors, forceFS) => {
                const elements = Array.from(document.querySelectorAll('video, iframe[src*="youtube"], iframe[src*="vimeo"], iframe[src*="dailymotion"], [class*="player"]'));
                const actions = [];

                for (let i = 0; i < elements.length; i++) {
                    const el = elements[i];
                    const rect = el.getBoundingClientRect();
                    const isVisible = rect.top >= 0 && rect.bottom <= (window.innerHeight || document.documentElement.clientHeight);
                    const isExcluded = excludeSelectors && el.closest(excludeSelectors);

                    if (isVisible && !isExcluded) {
                        if (el.tagName === 'VIDEO') {
                            await el.play().catch(() => {});
                            if (forceFS && el.requestFullscreen) el.requestFullscreen().catch(() => {});
                        } else {
                            el.scrollIntoView();
                            el.focus();
                        }
                        actions.push({ index: i, tagName: el.tagName });
                    }
                }
                return actions;
            }, config.EXCLUDE_SELECTORS, config.FORCE_FULLSCREEN_VIDEO);

            if (playbackResults.length > 0 && config.VIDEO_WAIT_FINISH) {
                for (const vid of playbackResults) {
                    console.log("[!] Video terdeteksi. Memproses...");

                    // BOLT OPTIMIZATION: Non-blocking status check to avoid stalling the main loop.
                    const isFinished = await frame.evaluate((index) => {
                        const elements = document.querySelectorAll('video, iframe[src*="youtube"], iframe[src*="vimeo"], iframe[src*="dailymotion"], [class*="player"]');
                        const el = elements[index];
                        if (el && el.tagName === 'VIDEO') {
                            return el.ended || (el.paused && el.currentTime > 0);
                        }
                        return true;
                    }, vid.index);

                    if (!isFinished) {
                        console.log("[i] Video sedang diputar. Melanjutkan pemeriksaan lain...");
                        // We return early but the main loop will call handleVideos again in the next iteration.
                        return;
                    }

                    await frame.evaluate(() => {
                        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
                    }).catch(() => {});
                }
            }
        } catch (e) {}
    }));
}
module.exports = { handleVideos };`;

files['Services/tab_service.js'] = `async function handleInternalTabs(page, config) {
    if (!config.AUTO_OPEN_INTERNAL_TABS) return;

    // BOLT OPTIMIZATION: Parallelize frame evaluations to reduce round-trip latency from O(N) to O(1).
    await Promise.all(page.frames().map(async (frame) => {
        try {
            await frame.evaluate((excludeSelectors) => {
                // Refined selectors: Avoid targeting lists or nav containers directly
                const selectors = '[role="tab"], .accordion-header, .tab-link, summary, [class*="tab-"]:not(ul):not(ol):not(nav):not(header), [id*="tab-"]:not(ul):not(ol):not(nav):not(header)';
                const tabs = Array.from(document.querySelectorAll(selectors));

                // BOLT OPTIMIZATION: Memoize sticky check to avoid redundant getComputedStyle calls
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

                        // Check if it's excluded by selector, by parent navigation tags, or by sticky/fixed position
                        const isExcluded = (excludeSelectors && tab.closest(excludeSelectors)) ||
                                           tab.closest('nav') ||
                                           tab.closest('header') ||
                                           tab.closest('footer') ||
                                           tab.closest('aside') ||
                                           ['menuitem', 'option', 'combobox'].includes(tab.getAttribute('role')) ||
                                           tab.getAttribute('aria-haspopup') === 'true' ||
                                           tab.closest('[role="navigation"]') ||
                                           tab.closest('[role="menubar"]') ||
                                           tab.closest('[role="menu"]') ||
                                           isInsideListNav ||
                                           isStickyOrFixed(tab);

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
module.exports = { handleInternalTabs };`;

files['Services/navigation_service.js'] = `async function handleNextPage(page, config) {
    if (!config.AUTO_CONTINUE_NEXT_PAGE) return false;

    // BOLT OPTIMIZATION: Parallelize frame evaluations to find the "Next" button faster across all frames.
    // This reduces round-trip latency from O(N) to O(1).
    const results = await Promise.all(page.frames().map(async (frame) => {
        try {
            return await frame.evaluate((excludeSelectors) => {
                const terms = [
                    'next', 'selanjutnya', 'lanjut', 'berikutnya', 'halaman berikut', '>', '»',
                    'materi berikutnya', 'unit berikutnya', 'lanjutkan', 'selesai', 'finish',
                    'checkpoint', 'tugas berikutnya', 'kuis berikutnya'
                ];
                const elements = Array.from(document.querySelectorAll('a, button, [role="button"], span, div.next-btn, .forward-btn, .next-button, .btn-next'));

                // BOLT OPTIMIZATION: Memoize sticky check to avoid redundant getComputedStyle calls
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

                const nextBtn = elements.find(el => {
                    try {
                        const text = (el.innerText || '').toLowerCase().trim();
                        const ariaLabel = (el.getAttribute('aria-label') || '').toLowerCase();
                        const title = (el.getAttribute('title') || '').toLowerCase();
                        const rel = (el.getAttribute('rel') || '').toLowerCase();
                        const cls = typeof el.className === 'string' ? el.className.toLowerCase() : '';
                        const role = el.getAttribute('role') || '';

                        const matchesText = terms.some(t =>
                            text === t ||
                            (text.length < 30 && text.includes(t)) ||
                            ariaLabel.includes(t) ||
                            title.includes(t)
                        );

                        const matchesRel = rel === 'next' || cls.includes('next-button') || cls.includes('btn-next') || cls.includes('next-btn');
                        const isVisible = el.offsetWidth > 0 && el.offsetHeight > 0;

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

                        return (matchesText || matchesRel) && isVisible && !isExcluded;
                    } catch (e) {
                        return false;
                    }
                });

                if (nextBtn) {
                    nextBtn.click();
                    return true;
                }
                return false;
            }, config.EXCLUDE_SELECTORS);
        } catch (e) {
            return false;
        }
    }));

    const found = results.includes(true);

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

                // Global try-catch for frame evaluation errors
                let isFinal = false;
                try {
                    isFinal = await page.evaluate(() => {
                        const finalTerms = ['networking basics course final exam', 'final exam', 'ujian akhir kursus', 'course completed', 'congratulations', 'certificate of completion'];
                        const bodyText = document.body.innerText.toLowerCase();
                        const titleText = document.title.toLowerCase();
                        return finalTerms.some(term => bodyText.includes(term) || titleText.includes(term));
                    });
                } catch (e) {
                    // Possible navigation or detached frame
                }

                if (isFinal) {
                    console.log(chalk.green.bold("\\n[SUCCESS] Target tercapai (Final Exam Selesai). Tools berhenti otomatis."));
                    break;
                }

                // Interaction Services with their own internal error handling
                await videoService.handleVideos(page, config);
                await tabService.handleInternalTabs(page, config);

                const reachedBottom = await scrollService.scrollStep(page, config);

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

    console.log(chalk.hex(uiConfig.colors.success).bold("\\nSesi selesai. Browser tetap terbuka untuk Anda."));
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
