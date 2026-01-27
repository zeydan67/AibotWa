async function scrollStep(page, config) {
    if (!config.AUTO_SCROLL_ENABLED) return false;

    // Parallelize frame scrolling evaluations to reduce round-trip latency from O(N) to O(1)
    // and combine significance and scroll checks into a single evaluate call.
    const frames = page.frames();
    const results = await Promise.all(frames.map(async (frame) => {
        try {
            return await frame.evaluate((distance, isMain) => {
                // Check if frame is significant (takes up > 10% of screen) or is the main frame
                const isSignificant = (window.innerWidth * window.innerHeight) > (window.screen.width * window.screen.height * 0.1);
                if (!isSignificant && !isMain) return true;

                const scrollers = [
                    document.documentElement,
                    document.body,
                    ...Array.from(document.querySelectorAll('div'))
                ].filter(el => el && el.scrollHeight > el.clientHeight);

                if (scrollers.length > 0) {
                    let reachedEnd = true;
                    scrollers.forEach(el => {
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
                    });
                    return reachedEnd;
                }
                return true;
            }, config.SCROLL_SPEED || 100, frame === page.mainFrame());
        } catch (e) {
            // Silently handle detached frames or evaluation errors
            return true;
        }
    }));

    // If any significant frame hasn't reached the bottom, isBottom is false
    const isBottom = !results.includes(false);

    // Ensure SCROLL_DELAY=0 is respected correctly
    const delay = typeof config.SCROLL_DELAY === 'number' ? config.SCROLL_DELAY : 1;
    await new Promise(r => setTimeout(r, delay * 1000));
    return isBottom;
}
module.exports = { scrollStep };
