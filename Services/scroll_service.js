async function scrollStep(page, config) {
    // BOLT OPTIMIZATION: Parallelize all frame evaluations and combine significance check with scroll logic.
    // This reduces round-trip latency from O(N) to O(1) and minimizes total evaluate calls per frame.
    const results = await Promise.all(page.frames().map(async (frame) => {
        try {
            return await frame.evaluate((distance, isMain) => {
                const res = { reachedEnd: true, isFinal: false };

                // BOLT OPTIMIZATION: Merge terminal state detection into scroll evaluation to reduce round-trips.
                // This also expands terminal detection to all frames (iframes).
                const terms = ['networking basics course final exam', 'final exam', 'ujian akhir kursus', 'course completed', 'congratulations', 'certificate of completion'];
                const titleText = document.title.toLowerCase();
                if (terms.some(t => titleText.includes(t))) {
                    res.isFinal = true;
                } else {
                    const bodyText = (document.body ? document.body.innerText : "").toLowerCase();
                    if (terms.some(t => bodyText.includes(t))) res.isFinal = true;
                }

                // Check if frame is significant (takes up > 10% of screen) or is the main frame
                const isSignificant = (window.innerWidth * window.innerHeight) > (window.screen.width * window.screen.height * 0.1);
                if (!isSignificant && !isMain) return res;

                const scrollers = [document.documentElement, document.body];
                const divs = document.getElementsByTagName('div');
                for (let i = 0; i < divs.length; i++) {
                    if (divs[i].scrollHeight > divs[i].clientHeight) scrollers.push(divs[i]);
                }

                if (scrollers.length > 0 && distance > 0) {
                    for (const el of scrollers) {
                        if (el === document.documentElement || el === document.body) {
                            window.scrollBy(0, distance);
                            if ((window.innerHeight + window.pageYOffset) < (document.documentElement.scrollHeight - 2)) {
                                res.reachedEnd = false;
                            }
                        } else {
                            el.scrollTop += distance;
                            if (el.scrollTop + el.clientHeight < el.scrollHeight - 2) {
                                res.reachedEnd = false;
                            }
                        }
                    }
                }
                return res;
            }, config.AUTO_SCROLL_ENABLED ? (config.SCROLL_SPEED || 100) : 0, frame === page.mainFrame());
        } catch (e) {
            return { reachedEnd: true, isFinal: false };
        }
    }));

    const isBottom = results.every(r => r.reachedEnd);
    const isFinal = results.some(r => r.isFinal);

    await new Promise(r => setTimeout(r, (config.SCROLL_DELAY || 1) * 1000));
    return { reachedBottom: isBottom, isFinal };
}
module.exports = { scrollStep };