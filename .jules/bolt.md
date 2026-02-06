## 2026-01-28 - Parallelizing Frame Evaluations and DOM Traversal Optimization
**Learning:** Sequential frame evaluations (`await frame.evaluate()`) create O(N) round-trip bottlenecks. Using `Promise.all()` reduces this to O(1). Additionally, `document.querySelectorAll('div')` followed by `.filter()` is expensive on complex DOMs; `document.getElementsByTagName('div')` with a manual loop is significantly more efficient. Command injection via raw string concatenation in `child_process.exec` is a critical risk when handling user-provided URLs.
**Action:** Use `Promise.all()` for multi-frame operations, prefer `getElementsByTagName` for performance-critical DOM searches, and always use `spawn` with argument arrays for security.

## 2026-01-29 - Optimizing Terminal State Checks
**Learning:** `document.body.innerText` is an O(N) operation that triggers reflow. Checking `document.title` first can skip this expensive check in most cases when searching for keywords like "final exam".
**Action:** Use hierarchical checks (title before body) for terminal state detection to minimize DOM traversal overhead.

## 2026-02-02 - Merging Evaluations to Reduce Latency
**Learning:** Every `page.evaluate` call adds significant round-trip overhead. Merging independent checks (like terminal state detection and scrollable container search) into a single unified evaluation cycle dramatically reduces the number of bridge calls and improves overall responsiveness of the automation loop.
**Action:** Always look for opportunities to bundle multiple browser-side operations into a single `evaluate` call per frame.

## 2026-02-04 - Ordering DOM Property Access for Performance
**Learning:** Accessing properties like `innerText` or `getBoundingClientRect` triggers expensive layout reflows. Ordering DOM checks from cheapest (attributes, `offsetWidth`) to most expensive (layout-triggering properties) can significantly improve performance when iterating over large numbers of elements.
**Action:** Always check visibility and cheap attributes before accessing `innerText` in DOM traversal loops.

## 2026-02-06 - Memoizing Redundant DOM and Context Lookups
**Learning:** Redundant lookups for the same elements (like main content containers) or repeated tree traversals (like navigation parent checks) across multiple elements in a single frame evaluation create significant unnecessary CPU overhead. Caching these results in a `Map` or local variable within the `evaluate` scope provides immediate performance gains. Using manual `for` loops on NodeLists instead of `Array.from().forEach()` also avoids unnecessary memory allocations and array overhead.
**Action:** Implement local memoization for repetitive DOM searches and ancestor checks during element iteration, and prefer manual `for` loops for performance-critical DOM traversal.
