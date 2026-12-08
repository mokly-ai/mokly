# No test pins a rebuilt stylesheet's cache insert

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from the branch
  `calummoore/conductive-stylesheet-compilations-once-3nk2`, review round 2:
  outside the scope, from the check of finding 8, "Tests miss the stylesheet
  cache refill".
- **Location:** `crates/mokly-graph/src/evaluation.rs:22-57`
  (`Session::resource`: the cache lookup at line 30, the read of the kept
  text at line 33, the bundler call at line 36, and the insert at line 46),
  `crates/mokly-graph/src/_tests_/stylesheet_text_tests.rs` (the session
  helper `stylesheet_session` and the rebuild test
  `rebuilds_an_uncached_stylesheet_through_the_bundler`),
  `crates/mokly-graph/src/cache.rs:92` (`MemoryCache::new`), and
  `crates/mokly-graph/src/cache_state.rs:68`.
- **Reason:** The same gap exists on `origin/main`, so it is older than the
  branch that found it.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Render cache:** the byte-bounded store of rendered documents and
    generated stylesheet bytes that all generations share, `RenderCache` and
    `MemoryCache` in `crates/mokly-graph/src/cache.rs`.
  - **Kept text:** the zlib-compressed CSS and SHA-256 digest of each
    generated stylesheet, which `StylesheetTexts` in
    `crates/mokly-graph/src/stylesheet_text.rs` keeps per render generation,
    up to 64 MiB.
  - **Stylesheet bundler:** `StylesheetBundler::bundle` in
    `crates/mokly-css/src/types.rs`, which builds the CSS of one stylesheet
    root.
- **Background:**
  - `Session::resource`, at `crates/mokly-graph/src/evaluation.rs:22-57`,
    serves the bytes of a generated stylesheet. It first looks up the render
    cache under the prepared output identity of the route, at line 30. On a miss, it
    takes the CSS from the kept text, at line 33. When the kept text has no
    entry for the route, it calls the stylesheet bundler, at line 36.
  - One insert, at lines 45-55, then puts the bytes into the render cache
    under the same key, for both sources, when the bytes match the prepared
    identity. The kept text always matches it, and a rebuild matches it when
    its output equals the prepared output. So the next read is a cache hit.
  - The "What This Crate Does" section of `crates/mokly-graph/README.md`
    says: "A read of the kept text puts the bytes into the render cache, as a
    bundle does." A design call of 2026-12-03 chose that insert for the kept
    text, so that the closure walks give the render cache the same inserts as
    on `main`.
  - Since 2026-12-03, a miss calls the bundler only for a stylesheet whose
    text stays out of the 64 MiB bound. On `origin/main` at `1a86f5182`,
    every miss called the bundler, and the same insert followed.
  - The unit tests of this code are in
    `crates/mokly-graph/src/_tests_/stylesheet_text_tests.rs`. Its helper
    `stylesheet_session` builds a session from a bundler, a render cache, and
    a kept text.
  - `rebuilds_an_uncached_stylesheet_through_the_bundler` gives an empty kept
    text and `MemoryCache::new(0, 0)`. That cache keeps no entry, at
    `crates/mokly-graph/src/cache_state.rs:68`. So the test asserts one
    bundler call for each read, and it cannot see the insert.
  - `reading_a_kept_stylesheet_refills_the_render_cache` gives one kept
    stylesheet and `MemoryCache::new(1024 * 1024, 0)`. It reads the route
    twice and asserts one miss and one hit in `cache.stats()`. It covers the
    insert after a read of the kept text only.
  - The integration tests prepare their generations through `Graph::prepare`,
    which keeps the text of each of their small stylesheets. So their misses
    read the kept text, not the bundler. The eviction test at
    `crates/mokly-render/tests/integration/cache_tests.rs:13` and the
    kept-text test at `crates/mokly-graph/tests/stylesheet_text_tests.rs:45`
    also use `MemoryCache::new(0, 0)`.
- **Problem:** No test fails when `Session::resource` skips the insert at
  `crates/mokly-graph/src/evaluation.rs:46` after a bundler rebuild, also on
  `origin/main`. With room in the render cache, two reads of such a
  stylesheet then give two misses and two bundler calls, not one of each. The
  rebuild test still passes, because its cache keeps nothing and it expects
  one bundler call for each read.
- **Impact if no action:** A later change can make each read of a stylesheet
  past the bound run the bundler again, after the render cache drops its
  bytes. That needs a catalogue whose compressed CSS passes the 64 MiB bound.
- **Root question:** How does a change that stops a rebuilt stylesheet from
  going back into the render cache fail a check before the merge?
- **Options:**
  - **A.** Add a unit test to `stylesheet_text_tests.rs` that uses the helper
    `stylesheet_session`. Give it an empty kept text,
    `MemoryCache::new(1024 * 1024, 0)`, and a bundler double that counts its
    calls and returns literal CSS. Read the route twice through
    `GeneratedResources::resource`. Assert the exact bytes of each read, one
    bundler call, and one miss and one hit in `cache.stats()`. Without the
    insert, the second read calls the bundler again and misses again. Test
    only. Effort: Small.
  - **B.** Change nothing. Both sources reach the one insert at line 46, and
    the refill test checks it through the kept text. Only a change that
    splits the two sources can drop the insert of one. Effort: Small.
  - **C.** Add a unit test with a mocked render cache. Its `get` returns
    nothing, and its `insert` clause expects the stylesheet key and the
    bundled bytes. It checks the call at the cache interface, not the hit of
    the next read. A change of the cache calls of `Session::resource` breaks
    it without a change of behaviour. Effort: Small.
- **Left out:**
  - A test through `Graph::prepare` with more than 64 MiB of compressed CSS.
    It costs that memory in each gate run, and the helper reaches the same
    path with a small input.
  - A read-through method on `RenderCache` that looks up and inserts in one
    call. `Session::resource` already has one insert for both sources, and
    the method reaches the trait and its mocks to close a test gap.
  - A digest read in the test. The test reads a stylesheet outside the kept
    text. Option G of `plans/follow-ups/rebuild-rehashes-unchanged-resources.md`
    answers the digest read of such a stylesheet from a recorded digest, with
    no read of `Session::resource`. Option F there covers kept stylesheets
    only. So the test reads bytes, which works under both.
- **Wider fix:** None. Both sources already share one insert, which is the
  structural fix. A test for the class would need the user's approval.
- **Previous examples:**
  - The read of the kept text had the same gap until the branch above added
    `reading_a_kept_stylesheet_refills_the_render_cache` on 2026-12-03.
  - `plans/follow-ups/capture-own-stylesheet-charge-untested.md` records the
    same kind of gap in the charge of the comparison capture.
- **Related:**
  - `plans/follow-ups/rebuild-rehashes-unchanged-resources.md`: the same
    code, `Session::resource`. Its option G answers the digest-only read of
    every generated stylesheet from a recorded digest. A digest read of a
    stylesheet outside the kept text then stops reaching the rebuild and the
    insert. Its option F covers kept stylesheets only. A here reads bytes, so
    it works under both. Neither item waits for the other.
  - `plans/follow-ups/serve-preparation-compresses-stylesheets.md`: its
    option C keeps no stylesheet text in the Serve head. Every render cache
    miss of a Serve head stylesheet then reaches the bundler and the insert
    that A here tests. Neither item waits for the other.
  - `plans/follow-ups/capture-own-stylesheet-charge-untested.md`: the same
    class, a step that two sources share and that a test checks only through
    the kept text. There the step is the charge of the comparison capture.
    Neither item waits for the other.
  - `plans/follow-ups/css-bundling-global-pool.md`: the same call, the
    bundler call of `Session::resource` at
    `crates/mokly-graph/src/evaluation.rs:36`. One of its candidate
    directions changes that call site. Such a change keeps the insert that A
    here tests. Neither item waits for the other.
  - `plans/follow-ups/coalesce-document-composition.md`: the same miss path,
    a rebuild after the render cache misses in `Session::resource`. Its
    options C and D coalesce concurrent rebuilds of one stylesheet root. Such
    a change keeps the insert that A here tests. Neither item waits for the
    other.
  - `plans/follow-ups/validation-identity-holds-input-lock.md`: the same
    rebuild call, at `crates/mokly-graph/src/evaluation.rs:36`. There, a
    validation worker runs that rebuild while it holds the input lock of an
    arena. The insert that A here tests follows that call. Neither item waits
    for the other.
- **Recommendation:** A. One small test beside the refill test checks the
  insert of the rebuild path through the real cache, under the right key.
- **Action:** fix after merge, apply A, because the gap is the same on
  `origin/main`, and the branch that found it changed only the kept-text
  source of that insert.
