async function scrollStep(page, config) {
    if (!config.AUTO_SCROLL_ENABLED) return { reachedBottom: false, isFinal: false };

    // BOLT OPTIMIZATION: Parallelize frame evaluations and consolidate checks (isSignificant, reachedBottom, isFinal)
    // to reduce round-trip latency from O(N*M) to O(1). This is crucial for multi-frame environments like Netacad.
    const results = await Promise.all(page.frames().map(async (frame) => {
        try {
            return await frame.evaluate((distance) => {
                // 1. Terminal state check (isFinal) - catching terminal state in any frame
                const finalTerms = ['networking basics course final exam', 'final exam', 'ujian akhir kursus', 'course completed', 'congratulations', 'certificate of completion'];
                const bodyText = document.body.innerText.toLowerCase();
                const titleText = document.title.toLowerCase();
                const isFinal = finalTerms.some(term => bodyText.includes(term) || titleText.includes(term));

                // 2. Significance check - skip insignificant iframes to save processing
                const isSignificant = (window.innerWidth * window.innerHeight) > (window.screen.width * window.screen.height * 0.1);
                const isMainFrame = window.self === window.top;

                if (!isSignificant && !isMainFrame) return { reachedBottom: true, isFinal };

                // 3. Scroll logic
                let reachedBottom = true;
                const scrollers = [];
                // BOLT OPTIMIZATION: Use getElementsByTagName for faster DOM traversal than querySelectorAll
                const divs = document.getElementsByTagName('div');
                for (let i = 0; i < divs.length; i++) {
                    const el = divs[i];
                    if (el.scrollHeight > el.clientHeight) scrollers.push(el);
                }

                if (document.documentElement.scrollHeight > document.documentElement.clientHeight) scrollers.push(document.documentElement);
                if (document.body.scrollHeight > document.body.clientHeight) scrollers.push(document.body);

                if (scrollers.length > 0) {
                    scrollers.forEach(el => {
                        if (el === document.documentElement || el === document.body) {
                            window.scrollBy(0, distance);
                            if ((window.innerHeight + window.pageYOffset) < (document.documentElement.scrollHeight - 2)) {
                                reachedBottom = false;
                            }
                        } else {
                            el.scrollTop += distance;
                            if (el.scrollTop + el.clientHeight < el.scrollHeight - 2) {
                                reachedBottom = false;
                            }
                        }
                    });
                }
                return { reachedBottom, isFinal };
            }, config.SCROLL_SPEED || 100);
        } catch (e) {
            // Silently handle detached frames
            return { reachedBottom: true, isFinal: false };
        }
    }));

    const reachedBottom = results.every(r => r.reachedBottom);
    const isFinal = results.some(r => r.isFinal);

    await new Promise(r => setTimeout(r, (config.SCROLL_DELAY || 1) * 1000));
    return { reachedBottom, isFinal };
}
module.exports = { scrollStep };