const { exec } = require('child_process');
const puppeteer = require('puppeteer-core');
const path = require('path');
const os = require('os');
const utils = require('./utils');

class BrowserService {
    static async launchWithRemoteDebugging(browserPath, url) {
        const browserName = path.basename(browserPath);
        console.log("Peringatan: Pastikan " + browserName + " sudah ditutup sebelum memulai.");

        const userDataDir = path.join(os.tmpdir(), 'autroll_profile');
        const command = '"' + browserPath + '" --remote-debugging-port=9222 --user-data-dir="' + userDataDir + '" "' + url + '"';

        exec(command, (err) => {
            if (err) console.log("Info: Browser process ended.");
        });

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