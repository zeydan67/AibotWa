/**
 * Optimized scrollStep:
 * - Parallelizes frame evaluations (Promise.all) to reduce round-trip latency from O(N) to O(1).
 * - Combines significance check and scrolling logic to reduce round-trips from 2 per frame to 1.
 * - Uses getElementsByTagName + loop for faster DOM traversal compared to querySelectorAll + Array.from + filter.
 * Expected Impact: ~5-10x faster frame processing in multi-frame environments.
 */
async function scrollStep(page, config) {
    if (!config.AUTO_SCROLL_ENABLED) return false;

    const scrollSpeed = config.SCROLL_SPEED || 100;
    const frames = page.frames();

    // Parallelize frame evaluations to reduce round-trip latency (O(N) -> O(1))
    const results = await Promise.all(frames.map(async (frame) => {
        try {
            // Combine significance check and scrolling logic into one evaluation to minimize round-trips
            return await frame.evaluate((distance, isMain) => {
                // Significance check: Main frame is always significant, others if > 10% of screen area
                const isSignificant = isMain || (window.innerWidth * window.innerHeight) > (window.screen.width * window.screen.height * 0.1);
                if (!isSignificant) return true;

                let reachedEnd = true;

                // Handle Window/Root Scrolling
                const scrollHeight = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
                if (scrollHeight > window.innerHeight) {
                    window.scrollBy(0, distance);
                    if ((window.innerHeight + window.pageYOffset) < (scrollHeight - 2)) {
                        reachedEnd = false;
                    }
                }

                // Handle Element-level Scrolling (e.g. scrollable divs)
                // Using getElementsByTagName + loop is faster than querySelectorAll + Array.from + filter
                const divs = document.getElementsByTagName('div');
                for (let i = 0; i < divs.length; i++) {
                    const el = divs[i];
                    if (el.scrollHeight > el.clientHeight) {
                        el.scrollTop += distance;
                        if (el.scrollTop + el.clientHeight < el.scrollHeight - 2) {
                            reachedEnd = false;
                        }
                    }
                }

                return reachedEnd;
            }, scrollSpeed, frame === page.mainFrame());
        } catch (e) {
            // Suppress errors from detached frames and assume they've reached the end
            return true;
        }
    }));

    // Wait for the configured delay
    await new Promise(r => setTimeout(r, (config.SCROLL_DELAY || 1) * 1000));

    // Return true only if ALL significant frames have reached the bottom
    return results.every(res => res);
}

module.exports = { scrollStep };
