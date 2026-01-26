async function scrollStep(page, config) {
    if (!config.AUTO_SCROLL_ENABLED) return false;

    let isBottom = true;

    const mainBottom = await page.evaluate((distance) => {
        const canScroll = document.documentElement.scrollHeight > window.innerHeight;
        if (canScroll) {
            window.scrollBy(0, distance);
            return (window.innerHeight + window.pageYOffset) >= (document.documentElement.scrollHeight - 2);
        }
        return true;
    }, config.SCROLL_SPEED || 100);

    isBottom = mainBottom;

    const frames = page.frames();
    for (const frame of frames) {
        try {
            const isSignificant = await frame.evaluate(() => {
                return (window.innerWidth * window.innerHeight) > (window.screen.width * window.screen.height * 0.1);
            }).catch(() => false);

            if (!isSignificant && frame !== page.mainFrame()) continue;

            const frameBottom = await frame.evaluate((distance) => {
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
            }, config.SCROLL_SPEED || 100);

            if (!frameBottom) isBottom = false;
        } catch (e) {}
    }

    await new Promise(r => setTimeout(r, (config.SCROLL_DELAY || 1) * 1000));
    return isBottom;
}
module.exports = { scrollStep };