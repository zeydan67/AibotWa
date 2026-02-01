## 2026-01-28 - Parallelizing Frame Evaluations and DOM Traversal Optimization
**Learning:** Sequential frame evaluations (`await frame.evaluate()`) create O(N) round-trip bottlenecks. Using `Promise.all()` reduces this to O(1). Additionally, `document.querySelectorAll('div')` followed by `.filter()` is expensive on complex DOMs; `document.getElementsByTagName('div')` with a manual loop is significantly more efficient. Command injection via raw string concatenation in `child_process.exec` is a critical risk when handling user-provided URLs.
**Action:** Use `Promise.all()` for multi-frame operations, prefer `getElementsByTagName` for performance-critical DOM searches, and always use `spawn` with argument arrays for security.

## 2026-01-29 - Optimizing Terminal State Checks
**Learning:** `document.body.innerText` is an O(N) operation that triggers reflow. Checking `document.title` first can skip this expensive check in most cases when searching for keywords like "final exam".
**Action:** Use hierarchical checks (title before body) for terminal state detection to minimize DOM traversal overhead.
