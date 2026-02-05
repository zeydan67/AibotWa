## 2026-02-03 - [Universal Tab Detection and Security Hardening]
**Learning:** Broad tab selectors like `[class*="tab-"]` can trigger global navigation or management menus if not properly filtered by ancestor context and content area. Command injection risks exist when using `child_process.exec` with direct user input for URLs.
**Action:** Use `isOutsideMainContent` to prioritize tabs within `#content` or `main`. Enhance `isNavigational` with comprehensive keywords (English and Indonesian). Always use `child_process.spawn` with an arguments array to safely launch browsers. Sync all changes into `generator.js` for project persistence.

## 2026-02-03 - [Consolidated Frame Evaluation Optimization]
**Learning:** In multi-frame environments, multiple sequential `await frame.evaluate()` calls cause massive latency due to Puppeteer round-trips (O(N*M)).
**Action:** Parallelize frame evaluations with `Promise.all()` and consolidate multiple checks (significance, scrolling, terminal state) into a single `evaluate` call per frame. This reduces round-trip latency to O(1) and improves terminal state detection accuracy by checking all frames simultaneously.

## 2026-02-05 - [Navigation Service Parallelization and Memoization]
**Learning:** Sequential frame evaluations in `handleNextPage` created significant O(N) latency. Additionally, repeated `getComputedStyle` calls for sticky/fixed checks in a loop were a major CPU bottleneck. Ordering property access (visibility before innerText) is crucial to avoid unnecessary reflows.
**Action:** Parallelized frame evaluations with `Promise.all()`, implemented `stickyCache` for memoization, and reordered checks to prioritize `offsetWidth`/`offsetHeight` before `innerText`. Synced all optimizations into `generator.js`.
