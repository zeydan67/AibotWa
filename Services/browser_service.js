const { spawn } = require('child_process');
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

            // Use spawn with argument array to prevent command injection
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

            browserProcess.on('error', (err) => {
                console.log("Info: Browser process error: " + err.message);
            });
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
module.exports = BrowserService;
