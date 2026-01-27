# Bolt's Journal - Autroll Pro

## 2025-01-27 - Parallel Frame Evaluation Pattern
**Learning:** Sequential `await frame.evaluate()` calls in a loop create a significant bottleneck in multi-frame environments (like Netacad) due to Puppeteer's round-trip latency. Parallelizing these calls with `Promise.all()` reduces latency from O(N) to O(1), where N is the number of frames.
**Action:** Always prefer `Promise.all(frames.map(...))` for non-dependent frame operations.
