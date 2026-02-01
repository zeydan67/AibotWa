async function scrollStep(page, config) {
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
module.exports = { scrollStep };