const utils = require('./utils');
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
module.exports = { handleVideos };