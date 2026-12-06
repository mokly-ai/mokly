# No test pins a self-compressed stylesheet's charge

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from the branch
  `calummoore/conductive-stylesheet-compilations-once-3nk2`, review round 1:
  outside the scope, from the check of finding 4, "Tests miss the shared
  stylesheet charge".
- **Location:** `crates/mokly-compare/src/capture_styles.rs:33-48`
  (`EncodedResource::style`), `:60-64` (`EncodedResource::retained_bytes`,
  which adds the compressed length at line 63), `:102` (the read of a
  stylesheet that has no kept text), and `:156` (the charge),
  `crates/mokly-compare/src/_tests_/capture_styles_tests.rs`, and
  `docs/protocol/mokly-comparison-capture.md:26-28`.
- **Reason:** The same gap exists on `origin/main`, so it is older than the
  branch that found it.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Comparison capture:** the bounded store of the inputs of one side: the
    head of a `build` or `publish` without Changes, and the base side of
    Serve. Since 2026-12-03, a build with Changes captures no side.
  - **Kept text:** the zlib-compressed CSS and SHA-256 digest of each
    generated stylesheet, which each render generation keeps up to 64 MiB,
    in `crates/mokly-graph/src/stylesheet_text.rs`.
  - **Self-compressed stylesheet:** a stylesheet that has no kept text, so
    the capture reads its CSS and compresses and hashes it itself.
- **Background:**
  - The capture style step in `crates/mokly-compare/src/capture_styles.rs`
    keeps each generated stylesheet of a side in the capture bound. The
    protocol requires it: "The side's validation summary, stylesheets, and
    asset digests come before views in the same bound", at
    `docs/protocol/mokly-comparison-capture.md:26-28`.
  - Each capture has a fixed bound of 256 MiB, at
    `crates/mokly-compare/src/capture_weight.rs:9` and `:12`. Serve's base
    capture runs the same step with the same bound, through
    `Changes::classify` and `capture_base` at
    `crates/mokly-compare/src/base_classification.rs:161`.
  - Since 2026-12-03 the step first asks the generation for the kept text,
    through `RenderGeneration::kept_stylesheet` at line 96, and keeps that
    shared buffer and digest. When the generation gives none, line 102 reads
    the CSS, and `EncodedResource::style` compresses and hashes it. That
    happens for each stylesheet past the 64 MiB bound of the kept text. It
    also happens for each stylesheet of a generation that gives no kept text.
  - Both kinds charge `256 + route.capacity() + resource.retained_bytes()`
    at line 156. `EncodedResource::retained_bytes` adds the struct size, the
    digest capacity, and the compressed length, at lines 60-64.
  - The tests of the step are in
    `crates/mokly-compare/src/_tests_/capture_styles_tests.rs`. Two of them
    use a fake generation that keeps no text:
    - `later_stylesheet_completion_keeps_the_first_route_in_the_budget` gives
      raw CSS bytes and uses a tight budget. Its first route is a missing
      stylesheet with no compressed bytes. Its second route does not fit even
      without its compressed bytes.
    - `later_stylesheet_failure_returns_the_first_route_error_and_stops_admission`
      returns an error for every route, at lines 90-92, and uses an
      unlimited budget.
  - The capture engine tests also use fakes with no kept text. Their two
    stylesheets hold 25 bytes of CSS each, at
    `crates/mokly-compare/src/_tests_/capture_engine/support.rs:29` and
    `:75-83`. Tests with a real generation reach the capture through
    `capture_base` or `capture_head`, which use the fixed 256 MiB bound.
  - Since 2026-12-03 the sharing test of the same file,
    `capture_shares_the_kept_stylesheet_buffer_and_digest_without_a_resource_read`
    at lines 24-63, also checks the charge of a buffer that the generation
    shares:
    - It computes the full charge as
      `256 + route.capacity() + mem::size_of::<EncodedResource>() + 64 + 20`.
      Its comment, at line 33, says "Charge the slot, route, resource,
      64-byte digest and 20-byte compressed stylesheet."
    - A budget of that charge keeps the stylesheet, and a budget one byte
      less keeps nothing. The values add up to 400 bytes.
    - The test gives zlib bytes and a digest, not CSS text. Both come from
      `p{color:red}`.
  - On `origin/main` at `1a86f5182`, every stylesheet was self-compressed.
    `retained_bytes` and the two tests above were the same, so the gap is
    the same there.
- **Problem:** No test fails when the capture stops charging the compressed
  CSS of a self-compressed stylesheet. A change that charges such a
  stylesheet without its compressed bytes passes every test.
- **Impact if no action:** A later change can let a capture hold more memory
  than its 256 MiB bound. That can happen in the head capture of a `build` or
  `publish` without Changes, and in the base capture of Serve. It needs a catalogue whose compressed CSS passes
  the 64 MiB bound of the kept text. The excess is the compressed CSS of each
  self-compressed stylesheet.
- **Root question:** How can a test prove that the capture charges the
  compressed CSS of a stylesheet that it compresses itself?
- **Options:**
  - **A.** Add a case to `capture_styles_tests.rs`. A fake generation with
    no kept text gives `p{color:red}` as raw CSS bytes. Compute the full
    charge as the sharing test does:
    `256 + route.capacity() + mem::size_of::<EncodedResource>() + 64 + 20`.
    The 20 is the length of the zlib text of `p{color:red}` at
    `Compression::fast()`. A budget of that charge keeps the stylesheet, and
    one byte less keeps nothing. Do not take the expected charge from
    `EncodedResource::retained_bytes`. See the case fail when the compressed
    length leaves the charge. Effort: Small.
  - **B.** Change nothing. Both kinds of stylesheet reach one
    `EncodedResource::retained_bytes`, and the sharing test now checks its
    full sum. Only a change that treats a self-compressed stylesheet apart
    can drop its charge. Effort: Small.
  - **C.** Extend `zero_and_partial_captures_fall_back_with_identical_review_bytes`
    in `crates/mokly-compare/src/_tests_/capture_engine/bound_tests.rs`.
    Give its fake generation one large self-compressed stylesheet whose
    charge decides how many views fit. Assert the number of kept views, and
    the same review bytes from the fallback. C tests the charge together
    with view admission. Effort: Medium.
- **Left out:**
  - A test with more than 64 MiB of compressed CSS through a real
    generation. It costs hundreds of MiB and several seconds in each gate
    run, and a fake generation reaches the same path with a small input.
  - A measurement of process memory. It cannot show which charge the
    capture made for a buffer.
  - A test whose expected charge comes from `retained_bytes`. The `testing`
    skill forbids an expected value from the code under test.
- **Wider fix:** None. Both kinds of stylesheet already reach one charge,
  `EncodedResource::retained_bytes`, which is the structural fix. A test for
  the class would need the user.
- **Previous examples:**
  - The charge of a shared buffer had no test either, until the branch above
    added the exact-budget case to the sharing test on 2026-12-03.
  - `09dffa72d` (#662, 2026-12-02) added
    `later_stylesheet_completion_keeps_the_first_route_in_the_budget`, whose
    budget does not depend on the compressed length.
- **Related:**
  - `plans/follow-ups/kept-view-charge-misses-new-fields.md`: the same
    class, a hand-written charge that a later change can shrink with no
    failing test, there in the reuse charge of Serve. Neither item waits for
    the other.
  - `plans/follow-ups/serve-preparation-compresses-stylesheets.md`: the same
    file and test. Its option B changes `KeptStylesheet::digest`, its reader
    at `crates/mokly-compare/src/capture_styles.rs:98`, and the sharing test.
    A here adds a case to the same test file. Neither item waits for the
    other.
  - `plans/follow-ups/stylesheet-rebuild-cache-insert-untested.md`: the same
    class, a step that two sources share and that a test checks only through
    the kept text. There the step is the render cache insert of
    `Session::resource`. Neither item waits for the other.
  - `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md`: a wrapper
    that drops the `kept_stylesheet` forward sends every stylesheet of the
    capture to the self-compressed path whose charge A here tests. Its option
    B makes that forward required. Neither item waits for the other.
  - `plans/follow-ups/capture-style-buffers-charge-length.md`: the same
    charge. Its options B and C charge each style buffer by its allocator
    block, so the full charge that A here pins changes. Whichever lands
    second updates the expected value. Neither item waits for the other.
  - `plans/follow-ups/capture-summary-charge-skips-block-rounding.md`: the
    same charge at `crates/mokly-compare/src/capture_styles.rs:156`. Its
    option B charges the route and digest strings by their blocks, so the
    full charge that A here pins changes. Whichever lands second updates the
    expected value. Neither item waits for the other.
  - `plans/follow-ups/head-only-builds-view-pass.md`: the same capture. Its
    work removes the head capture of a `build` or `publish` without Changes,
    which the impact here names, and it changes `capture_weight.rs`, which
    this item cites at `:12`. Serve's base capture stays. Cal chose that work
    on 2026-12-05. Neither item waits for the other.
- **Recommendation:** A. One small case in the existing test file checks the
  charge of the path that a catalogue past the 64 MiB bound uses.
- **Action:** fix after merge, apply A, because the gap is the same on
  `origin/main`, and the branch that found it did not change that path.
