# The cache notes say contention blocks the probe

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from round 1 of the review of the branch
  `calummoore/remote-cache-feature-jkjb`: a problem outside the scope that the
  Mokly docs reviewer found.
- **Location:** `crates/mokly-graph/cache.md:90`, section "Render store", and
  `crates/mokly-compare/src/render_store.rs:223`, `CachedDocuments::contains`
  in the `DocumentBackend` implementation of line 219, the probe that the
  sentence describes.
- **Reason:** The sentence and the probe code are the same on `main` at commit
  `0af02ed9a`, before this branch, so the fix belongs to a later docs change.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Store index:** the in-memory map from a store key to the stored entry
    that holds its document. Each process builds it when it opens the render
    store.
  - **Probe:** `DocumentStore::contains`, a check of the store index without
    disk reads. Early-render miss discovery uses it after the render cache
    probe, to list the routes that need an early render.
- **Background:**
  - `crates/mokly-graph/cache.md` describes the caches of `mokly-graph` for
    developers. Its section "Render store" says that the probe reads the
    prepared index without IO, and: "An unprepared, contended, or disabled
    index gives no hit."
  - Commit `77021d88c` (#452, 2026-11-21) wrote that sentence. Then the probe
    took the index lock with `try_lock`, so a held lock gave no hit.
  - Commit `85af99d75` (#456, 2026-11-21) made the probe read the last
    published snapshot of the index, with no lock. The sentence did not
    change.
  - `CachedDocuments::contains` now returns false only when the store is off,
    or when its index is not prepared or lacks the key.
    `DocumentWriter::contains` also returns false when the writer disabled
    the store.
  - `docs/protocol/mokly-render-store.md`, "Reads", holds the snapshot
    decision: another operation that reads or updates the index never turns a
    read of an indexed document into a miss.
- **Problem:** The sentence lists a contended index as a cause of a probe miss,
  but the probe reads the last published snapshot without the index lock.
- **Impact if no action:** A reader expects early-render misses during index
  updates that the code does not make, and can look for a contention bug that
  does not exist.
- **Root question:** How does the code guide describe when the index probe
  gives no hit?
- **Options:**
  - **A.** Remove "contended": "An unprepared or disabled index gives no hit."
    Effort: Small.
  - **B.** Do A, and add that the probe reads the last published snapshot, so
    an index update never hides a hit. Effort: Small.
- **Left out:** A change of the probe to match the sentence, because the
  snapshot decision of the render store page rejected a miss while another
  operation holds the index. Fewer than three approaches are real, because
  the sentence is right or wrong.
- **Wider fix:** None. The rule in force is in the shared `documentation`
  skill: a change keeps each doc in line with the behaviour of the code in the
  same change, and a doc that contradicts the code is stale. #456 changed the
  probe and missed this sentence.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/serve-store-index-limit.md`: the same store index. Its
    options change how Serve and the one-shot commands build it.
- **Recommendation:** B. It removes the false cause, and it names the snapshot
  that keeps the probe free of contention.
- **Action:** fix after merge, apply B, because the sentence is an unchanged
  line of the branch that found it.
