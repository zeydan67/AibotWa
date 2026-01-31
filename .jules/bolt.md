## 2025-01-31 - Parallelize frame evaluations
**Learning:** Sequential `frame.evaluate` calls in Puppeteer introduce significant round-trip latency (O(N)), especially in multi-frame environments like Netacad. Parallelizing these with `Promise.all` and combining multiple checks into a single `evaluate` call reduces latency to O(1).
**Action:** Always check if frame evaluations can be parallelized or combined when working with multi-frame applications.
