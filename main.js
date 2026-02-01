const fs = require('fs');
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
    console.log(chalk.hex(uiConfig.colors.primary).bold("\n========================================"));
    console.log(chalk.hex(uiConfig.colors.primary).bold("      " + uiConfig.banners.main));
    console.log(chalk.hex(uiConfig.colors.primary).bold("========================================\n"));

    if (!checkAdmin()) {
        console.log(chalk.red.bold("[!] PERINGATAN: Jalankan CMD/Powershell sebagai ADMINISTRATOR agar tools jalan sempurna!\n"));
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
    const pf = process.env.PROGRAMFILES || 'C:\\Program Files';
    const pf86 = process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)';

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
        console.log(chalk.red("\n[!] Gagal terhubung. Pastikan browser sudah ditutup total sebelum menjalankan tools."));
        return;
    }

    const page = (await browser.pages())[0];

    console.log(chalk.yellow("\n[i] Browser terdeteksi dan siap."));
    const { startConfirm } = await inquirer.prompt([{ type: 'confirm', name: 'startConfirm', message: 'Tools siap dimulai. Jalankan sekarang?', default: true }]);

    if (!startConfirm) {
        console.log(chalk.blue("Dibatalkan oleh pengguna."));
        return;
    }

    readline.emitKeypressEvents(process.stdin);
    if (process.stdin.isTTY) process.stdin.setRawMode(true);

    const showStatus = () => {
        console.log(chalk.cyan(`\n[STATUS] PAUSE: ${isPaused ? 'YES' : 'NO'} | SCROLL: ${config.AUTO_SCROLL_ENABLED ? 'ON' : 'OFF'} | TABS: ${config.AUTO_OPEN_INTERNAL_TABS ? 'ON' : 'OFF'} | VIDEO: ${config.AUTO_PLAY_VIDEO ? 'ON' : 'OFF'}`));
    };

    process.stdin.on('keypress', (str, key) => {
        if (key.name === 'p') {
            isPaused = !isPaused;
            console.log(isPaused ? chalk.yellow("\n[PAUSED] Tools dihentikan sementara.") : chalk.green("\n[RESUMED] Melanjutkan pekerjaan..."));
            showStatus();
        } else if (key.name === 's') {
            config.AUTO_SCROLL_ENABLED = !config.AUTO_SCROLL_ENABLED;
            console.log(chalk.magenta(`\n[TOGGLE] Auto Scroll: ${config.AUTO_SCROLL_ENABLED ? 'ENABLED' : 'DISABLED'}`));
            showStatus();
        } else if (key.name === 'v') {
            config.AUTO_PLAY_VIDEO = !config.AUTO_PLAY_VIDEO;
            console.log(chalk.magenta(`\n[TOGGLE] Auto Video: ${config.AUTO_PLAY_VIDEO ? 'ENABLED' : 'DISABLED'}`));
            showStatus();
        } else if (key.name === 't') {
            config.AUTO_OPEN_INTERNAL_TABS = !config.AUTO_OPEN_INTERNAL_TABS;
            console.log(chalk.magenta(`\n[TOGGLE] Auto Tabs: ${config.AUTO_OPEN_INTERNAL_TABS ? 'ENABLED' : 'DISABLED'}`));
            showStatus();
        } else if (key.name === 'q' || (key.ctrl && key.name === 'c')) {
            shouldExit = true;
            console.log(chalk.red("\n[EXIT] Mengakhiri sesi tools..."));
            process.exit();
        }
    });

    console.log(chalk.green.bold("\n[RUNNING] Autroll sedang berjalan!"));
    console.log(chalk.cyan("KONTROL: P (Pause) | S (Scroll) | V (Video) | T (Tabs) | Q (Quit)\n"));
    showStatus();

    while (!shouldExit) {
        if (!isPaused) {
            try {
                if (page.isClosed()) {
                    console.log(chalk.red("\n[!] Browser atau halaman ditutup."));
                    break;
                }

                // BOLT OPTIMIZATION: Optimize terminal state check.
                // Check title first (fast) and only then check body.
                let isFinal = false;
                try {
                    isFinal = await page.evaluate(() => {
                        const finalTerms = ['networking basics course final exam', 'final exam', 'ujian akhir kursus', 'course completed', 'congratulations', 'certificate of completion'];
                        const titleText = document.title.toLowerCase();
                        if (finalTerms.some(term => titleText.includes(term))) return true;

                        // Only perform expensive body traversal if title doesn't match
                        const bodyText = document.body.innerText.toLowerCase();
                        return finalTerms.some(term => bodyText.includes(term));
                    });
                } catch (e) {
                    // Possible navigation or detached frame
                }

                if (isFinal) {
                    console.log(chalk.green.bold("\n[SUCCESS] Target tercapai (Final Exam Selesai). Tools berhenti otomatis."));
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
                        console.log(chalk.blue("\n[i] Halaman terakhir tercapai atau tombol next tidak ditemukan."));
                        break;
                    }
                    await utils.sleep(3000);
                }
            } catch (err) {
                // Handle context destruction or detachment, log significant errors
                if (!err.message.includes('Execution context was destroyed') && !err.message.includes('detached')) {
                    console.error(chalk.red("\n[!] Terjadi error: " + err.message));
                }
                await utils.sleep(2000);
            }
        } else {
            await utils.sleep(1000);
        }
    }

    console.log(chalk.hex(uiConfig.colors.success).bold("\nSesi selesai. Browser tetap terbuka untuk Anda."));
}

main().catch(err => console.error("Critical Error:", err));
