const utils = require('./utils');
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
module.exports = { handleVideos };