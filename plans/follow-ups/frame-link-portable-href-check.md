# Frame links skip the portable address check

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from the research of the plan
  `plans/static-deployments-at-fixed-addresses.md` on the branch
  `calummoore/static-deployments-at-fixed-addresses-xf4k`.
- **Location:** `docs/protocol/mokly-navigation.md:133-135`,
  `packages/frame/src/adapters/same_origin_navigation.ts:47-64`, and
  `crates/mokly-html/src/links.rs:139-176`.
- **Reason:** The doc and the code disagree on `main` at `7a13a47f4` since
  PR #199, outside the work of the branch that found it, and the user
  decides which side is right.

- **Source:** Design.
- **Category:** Docs or spec.
- **Terms:**
  - **Link marker:** the `data-mokly-link` attribute that the core writes on
    a native link to a catalogue entry, with the derived
    `data-mokly-target`.
  - **Portable address:** the relative `href` that the core writes beside
    the marker, so that the page works outside the shell.
  - **Link enhancement:** the shell's handling of a marked link in a frame.
    It opens the canonical `/view/{path}/` address instead of the portable
    address.
  - **Frame probe:** the script that the static build adds to each current
    page, so that a host on another origin can inspect the frame.
- **Background:**
  - The Browse Presentation section of `docs/protocol/mokly-navigation.md`
    says, at lines 133-135, that the parent "recomputes the expected
    portable `href` of the marker's destination for the frame's view and
    declines a marked link whose `href` differs".
  - Commit `4c3fd17ad` (PR #30, 2026-08-25) added the rule. Its delivery
    adapter, `src/browse/document_adapter.ts:124-133`, ran the check and
    failed with "trusted marker ${marker} has a mismatched portable href".
    Commit `d935e6a66` (PR #199) deleted `src/browse/` and reworded the rule
    so that "the parent" runs the check. No code took the check over, and
    neither the PR #199 commit message nor its plan records a decision to
    drop it.
  - In the same-origin adapter, `classifyLocalActivation` in
    `packages/frame/src/adapters/same_origin_navigation.ts:47-64` reads only
    `data-mokly-link`, `data-mokly-target`, and `download`. The
    `FrameNavigation` event carries no `href`. No code under
    `packages/frame/src` or `packages/viewer/src` reads the `href` of a
    marked link for this check.
  - In a cross-origin frame, the frame probe carries logical paths, "never
    consumer hrefs", under `docs/protocol/mokly-frame-link-navigation.md:14-16`.
    The build writes the probe map from the core's link record, in
    `crates/mokly-static/src/frame_probe.rs:118-168`.
  - The core writes both values from one destination, in
    `crates/mokly-html/src/links.rs:157-176`, under the requirement in
    `docs/protocol/mokly-logical-links.md:9-26`. It rejects an authored
    `data-mokly-link` at `links.rs:103-107` and in
    `crates/mokly-html/src/source_checks.rs`. One input only warns: the
    marker on a `mokly-ignore` wrapper in a saved slot, which leaves no
    element in the composed document.
  - Tests pin the pairs that the core writes:
    `crates/mokly-html/src/_tests_/navigation_sweep_tests.rs:98` and the
    `render_tests__*.snap` files under `crates/mokly-graph/tests/snapshots/`.
- **Problem:** The protocol doc states a check that no adapter runs. A
  marked link whose portable address differs from its marker opens the
  marker's destination.
- **Impact if no action:** A review of navigation code against the doc finds
  a requirement that the code does not meet. A core bug that writes a wrong
  portable address beside a correct marker shows only in the core's own
  tests and snapshots, not in Browse.
- **Root question:** Does Browse need to compare the portable address of a
  marked link with its marker before it enhances the link?
- **Options:**
  - **A.** Remove the sentence from `docs/protocol/mokly-navigation.md`. The
    core writes both values, and no authored marker reaches a composed
    document, so the marker alone is trusted. It changes a protocol
    requirement, and a wrong portable address beside a correct marker then
    stays unseen in Browse. Effort: Small.
  - **B.** Implement the check in the same-origin adapter. It computes the
    expected relative address from the frame's view route and the marker's
    destination, and declines a link whose `href` differs. TypeScript must
    copy the Rust destination rule in
    `crates/mokly-html/src/link_destination.rs:12-58` and the Rust
    `relative` function in `crates/mokly-model/src/routes.rs:42-48`. Today
    TypeScript has only `viewRoute` and `documentRoute`, in
    `packages/viewer/src/navigation/routes.ts:21-41`, and the adapter has no
    catalogue. A copy that drifts from the Rust rule declines valid links.
    The cross-origin path needs no change. Effort: Medium.
  - **C.** Check the pair in the core when it composes the document, in
    `crates/mokly-html/src/links.rs:139-176`, so that a page with a marker
    and a different portable address fails its render. It adds a new render
    failure, which the always-on rules reserve for the user. It can fail
    only on a core bug, because one block writes both values. Effort:
    Medium.
- **Left out:** Change nothing. The doc and the code then keep disagreeing,
  which fails the goal of an aligned spec.
- **Wider fix:** None, because the `documentation` skill already holds the
  class of a doc that contradicts the code. C detects the case at render
  time, so it is a guard, not a structural fix.
- **Previous examples:** The check itself ran in
  `src/browse/document_adapter.ts:124-133` until commit `d935e6a66`
  (PR #199). `plans/follow-ups/saved-slot-duplicate-navigation.md` records
  another rule of a navigation doc that does not run for one input.
- **Related:**
  - `plans/follow-ups/reserved-navigation-names-in-authored-html.md`: the
    same code, `crates/mokly-html/src/links.rs:103-107`, whose rejection of
    authored markers option A trusts. Its open options change how authored
    markers fail. Neither item waits for the other.
  - `plans/follow-ups/saved-slot-duplicate-navigation.md`: the saved-slot
    input that skips the reserved attribute checks. It cannot produce a
    mismatched pair. Neither item waits for the other.
- **Recommendation:** A. The core writes both values from one destination,
  its tests pin the pairs, and no authored marker reaches a composed page.
  B copies a Rust rule into TypeScript, and C adds a render failure that
  only a core bug can trigger.
- **Action:** ask the user, because the doc and the code disagree, and the
  user decides which side is right. No recorded decision covers the drop of
  the check: neither the PR #199 commit message nor its plan records one.
