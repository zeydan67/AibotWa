async function scrollStep(page, config) {
    if (!config.AUTO_SCROLL_ENABLED) return false;
    const isBottom = await page.evaluate((distance) => {
        window.scrollBy(0, distance);
        return (window.innerHeight + window.pageYOffset) >= (document.documentElement.scrollHeight - 2);
    }, config.SCROLL_SPEED || 100);

    await new Promise(r => setTimeout(r, (config.SCROLL_DELAY || 1) * 1000));
    return isBottom;
}
module.exports = { scrollStep };