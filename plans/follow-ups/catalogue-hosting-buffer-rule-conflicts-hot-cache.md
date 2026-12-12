# Hosting page denies whole-body buffering that the cache does

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from the finding check of the branch `calummoore/mokly-desktop-preview-error-13rm`.
- **Location:** `docs/protocol/cloud/catalogue-hosting-storage.md`, section "Storage Boundary" (split out of `docs/protocol/cloud/catalogue-hosting.md` on 2026-12-10), and `docs/protocol/cloud/catalogue-delivery.md`, section "Bounded Hot Cache".
- **Reason:** The conflict was already on `origin/main` before that branch.

- **Background:** The hosting page says that the origin never buffers a whole representation. The delivery page lets the catalogue process keep verified full objects of up to 8 MiB in a bounded memory cache.
- **Problem:** The two protocol pages disagree about whole-body buffering.
- **Impact if no action:** A reader cannot tell which rule is in force.
- **Root question:** Which rule about whole-body buffering is in force for the catalogue origin?
- **Options:**
  - **A.** Limit the hosting sentence to bodies that the cache does not hold, and link the hot cache section. Effort: Small.
  - **B.** Remove the sentence and keep the rule only on the delivery page. Effort: Small.
- **Left out:** Removing the hot cache changes the code for a wording problem.
- **Wider fix:** B. One home for the buffering rule.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/hot-cache-logs-each-eviction.md`: the same protocol section. Its option D changes the tracing sentence of the section "Bounded Hot Cache" of `docs/protocol/cloud/catalogue-delivery.md`, which option B here makes the only home of the buffering rule.
- **Recommendation:** B. The delivery page already owns the cache and streaming rules.
- **Action:** fix after merge, apply B, because the problem is outside the diff.
