# Serve indexes only 16,384 stored documents

- **Severity:** Medium. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from the branch `calummoore/remote-cache-feature-jkjb`,
  the documentation check of stage 1 of the remote render cache, item 2.
- **Location:** `crates/mokly-compare/src/render_store.rs:20` and `:149-156`,
  the limit `SERVE_INDEX_LIMIT` and `CachedDocuments::for_command`;
  `crates/mokly-compare/src/render_store_state.rs:137` and
  `crates/mokly-compare/src/render_store_write.rs:57-67`, where the index
  fills and where each write copies it; `crates/mokly-cli/src/render_store_runtime.rs:63-72`,
  where `build` and `publish` lift the limit;
  `crates/mokly-compare/src/_tests_/render_store_boundary_tests.rs:213-218`,
  the test of the limit; `docs/protocol/mokly-render-store.md`, sections
  "Reads", "Bound And Eviction", and "Restarts And Deletion".
- **Reason:** No option is clearly best before someone measures the index
  memory of a full 2 GiB store, and the options change protocol text.

- **Source:** Implementation.
- **Category:** Performance.
- **Terms:**
  - **Render store:** the on-disk cache of complete rendered documents, in the
    render kind of the Mokly cache directory.
  - **Store key:** the digest that names one stored document: its document key
    and the build identity of the Mokly build that rendered it.
  - **Store index:** the in-memory map from a store key to the stored entry
    that holds its document. Each process builds it when it opens the store.
  - **One-shot command:** `mokly build` or `mokly publish`, which run once and
    exit, unlike Serve.
  - **Changes:** the comparison of the working tree with its base, which Serve
    computes after it starts.
- **Background:**
  - Stage 1 of `plans/remote-render-cache.md` made `build` and `publish` read
    and write the render store, and raised its bound from 128 MiB to 2 GiB.
  - Serve indexes at most 16,384 stored documents when it opens the store,
    most recently used first, as before stage 1. A key outside the index is a
    miss (`crates/mokly-compare/src/render_store_read.rs:30-31`).
  - One-shot commands index every stored document, so their index has no
    bound. Each store write copies the whole index, so the old and the new
    index are in memory together for a moment.
  - The catalogue `Firna-AI/conductive` stored about 62,971 bytes for each
    view in one measurement of 2026-12-02. At that size a full 2 GiB store
    holds about 34,000 documents, and at the 14 KiB of smaller catalogues
    about 150,000.
- **Problem:** Serve does not see stored documents beyond the first 16,384,
  so it renders them again. The one-shot index grows with the store, and
  nobody has measured the memory of one index entry. No timing record reports
  index memory.
- **Impact if no action:** After large builds fill the store, Serve's first
  Changes renders documents that the store already holds. A one-shot command
  can hold an index of tens of thousands of entries, twice during a write.
- **Root question:** How does every command reuse every stored document within
  a known memory bound?
- **Options:**
  - **A.** State the 16,384-document limit of Serve in "Reads", and keep the
    one-shot index unbounded. Serve keeps its extra renders after large
    builds. Effort: Small.
  - **B.** Measure the index memory of a full 2 GiB store, with a fixture that
    fills the store and a timing field for index bytes. When the index is
    small, lift the limit in Serve too. The fixture and the field are new
    work. Effort: Medium.
  - **C.** Replace the Serve limit and the unbounded one-shot index with one
    byte bound on index memory, stated in the page. A key outside a bounded
    index is a miss, so a `build` or `publish` that stores more than the
    index holds renders some views again, which "Bound And Eviction" says it
    must not. Effort: Medium.
- **Left out:** A store read without an index, because a stored entry holds a
  batch of documents and the disk has no map from a key to its entry, so each
  read would scan entries.
- **Wider fix:** C, for Serve only, since B shows the one-shot index cost. A
  byte bound holds for every document size.
- **Previous examples:** The decision of "Bound And Eviction" rejected a fixed
  count of entries for the store itself, because document sizes vary.
- **Related:**
  - `plans/follow-ups/render-store-inventory-cancel-drops-fault.md`: the same
    startup index loop in `render_store_state.rs`.
  - `plans/follow-ups/serve-ready-delta-after-snapshot-reads.md`: the same
    index snapshot code. Option B adds index work to what it measures.
- **Recommendation:** B. It keeps the reuse rule for every command when the
  measured index is small, and it gives the numbers that C needs otherwise.
- **Action:** ask the user, because no option is clearly best before the
  measure, and each option changes protocol text.
