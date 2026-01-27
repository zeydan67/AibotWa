const frames = Array(10).fill(0).map((_, i) => ({
    evaluate: async (fn, ...args) => {
        await new Promise(r => setTimeout(r, 50)); // Simulate 50ms round-trip latency
        return true;
    }
}));

const page = { frames: () => frames };

async function runBenchmark() {
    console.log("Benchmarking 10 frames with 50ms latency each...");

    // Sequential
    const startSeq = Date.now();
    for (const frame of page.frames()) {
        await frame.evaluate(() => {});
    }
    const endSeq = Date.now();
    const seqTime = endSeq - startSeq;
    console.log(`Sequential time: ${seqTime}ms`);

    // Parallel
    const startPar = Date.now();
    await Promise.all(page.frames().map(frame => frame.evaluate(() => {})));
    const endPar = Date.now();
    const parTime = endPar - startPar;
    console.log(`Parallel time: ${parTime}ms`);

    console.log(`Improvement: ${((seqTime - parTime) / seqTime * 100).toFixed(2)}%`);
    console.log(`Reduction in latency: ${seqTime - parTime}ms`);
}

runBenchmark();
