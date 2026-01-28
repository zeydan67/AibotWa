# Bolt's Journal - Performance Optimizations

## 2026-01-28 - Parallelizing Frame Evaluations
**Learning:** In Puppeteer/automation projects with many iframes (like Netacad), sequential `await frame.evaluate()` calls inside a loop create a significant bottleneck due to round-trip latency. Parallelizing these with `Promise.all()` and combining multiple checks (significance + action) into a single `evaluate` call per frame reduces the overhead from O(N) to O(1).
**Action:** Always check if frame-level operations can be parallelized and if multiple browser-side checks can be combined into one script.

## 2026-01-28 - Memoizing DOM Traversal Styles
**Learning:** Repeatedly calling `window.getComputedStyle()` inside a loop, especially while traversing up the DOM tree, is extremely expensive as it forces multiple layout reflows. Using a `Map` to memoize the results of these checks (e.g., for `fixed` or `sticky` positioning) significantly reduces execution time when processing many elements.
**Action:** Implement memoization for any recursive or iterative DOM property checks that involve expensive operations like `getComputedStyle`.
