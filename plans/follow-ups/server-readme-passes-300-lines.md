# The server README passes 300 lines

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-10, from the branch
  `calummoore/agents-panel-m33-serve-build-state-route-dvre`, pull request
  #813, review round 3, finding 17, with the new options of its check.
- **Location:**
  - `crates/mokly-server/README.md:155-174`, the passage on the render
    record and its settlement.
  - `crates/mokly-server/code.md:20-29`, the `backend_render.rs` entry of
    the code guide.
  - `crates/mokly-server/src/backend_render.rs:28-157`, `RenderSlot`,
    `Renders::settle`, and `Renders::settled_usage`.
  - `docs/protocol/mokly-on-demand.md:15-32`, section "Startup And
    Completeness".
- **Reason:** This review ran after the second fix round, and the finding is
  not critical, so it waits until after the merge.

- **Source:** Review.
- **Category:** Repository rule.
- **Terms:**
  - **Settlement:** the step in which `Renders::settle` checks a finished
    render and writes the record of its route: the usage, the source of
    that usage, and the newest render result.
  - **Code guide:** `crates/mokly-server/code.md`, the page beside the
    README that lists the source files of the crate. `background.md` and
    `delivery.md` are the other topic pages of the crate.
- **Background:**
  - The shared always-on rules target about 200 lines for a file and split a
    file that passes 300. No gate reads the length of a README.
  - The `documentation` skill puts mechanics and call order in the code and
    its doc comments, not in a README. The `rust` skill asks for doc
    comments on private items that hold invariants that are not obvious.
  - `crates/mokly-server/README.md` has 257 lines on `origin/main`. The
    branch above grew it to 298 lines, then to 307 lines in its last fix.
    That fix added 6 lines to the settlement passage and 3 lines to "Key
    Code".
- **Problem:** The README has 307 lines, past the split limit of 300. Its
  settlement passage at lines 155-174 restates the rule that the
  `backend_render.rs` entry of `code.md:20-29` also gives.
- **Impact if no action:** Readers must check two descriptions of the same
  render path, and each later change of the rule must find both. The README
  stays past the limit.
- **Root question:** Where does each part of the settlement text live, the
  public rule, the entry points, and the mechanics, so that each part has
  one home and the README stays under 300 lines?
- **Options:**
  - **A.** Keep the public behaviour and a link in the README. Use the code
    guide for the settlement details. The mechanics stay in Markdown.
    Effort: Small.
  - **B.** Move the larger implementation overview to a new crate guide,
    and keep the public entry points in the README. This moves more links.
    Effort: Medium.
  - **C.** Move the settlement rules into the doc comments of
    `crates/mokly-server/src/backend_render.rs`, on `RenderSlot`,
    `Renders::settle`, and `Renders::settled_usage`.
    - The rules are: the first render that ends fills the usage. A later
      render keeps that usage. A probe refusal writes `unavailable`. A
      render that passes the probe after a refusal writes the usage of the
      document again. Each caller settles under the render gate before
      delivery.
    - Cut `README.md:155-174` to the public boundary.
      `Documents::render_state` gives the newest result with the plain
      errors of `dyn FailureText`, and `NoFailureText` keeps none. With a
      host origin, a probe refusal is a failed render. Link
      `docs/protocol/mokly-on-demand.md#startup-and-completeness`.
    - Keep the "Key Code" entry. Cut the `backend_render.rs` entry of
      `code.md` to one sentence.
    - The README then has about 296 lines. The Rust file has about 250
      lines, under its cap of 300.
    - Effort: Small.
  - **D.** Make the changed-file length audit also read changed Markdown
    outside `docs/protocol/`, with an exact-cap table. This is option B of
    `plans/follow-ups/changed-files-have-no-length-check.md`. It adds a gate
    rule, so it waits for the user there. Effort: Medium.
  - **E.** Move every mechanics passage of "What This Crate Does" into the
    doc comments of the code that it names. These are the detail records,
    the revisions, and the identity at `README.md:60-96`, the read of the
    build state by `build_state::capture` at `:147-155`, and the settlement
    passage. The README then keeps the
    behaviour, the entry points, and the links, and gets near the 200-line
    target. E moves text that is on `origin/main`, so the deletion audit of
    the `git-commit` skill applies. Effort: Medium.
- **Left out:**
  - Removing blank lines. The always-on rules forbid it, and it keeps the
    copy.
  - A third page for the settlement details alone. C and A put the text in
    place without a new page, so they are better on every point for this
    passage.
  - A recorded length exception. It breaks the split rule, which stays, and
    it keeps the copy. C is Small and needs no exception.
- **Wider fix:** D. It reports a long README in the change that grows it. D
  adds a gate rule, so it is blocked and waits for the user in
  `plans/follow-ups/changed-files-have-no-length-check.md`. This item is a
  current case of that class.
- **Previous examples:** `98acea685`, pull request #414, split the cache
  integration guidance of the graph crate from its README.
  `plans/follow-ups/shell-readme-length.md` recommends the same move to doc
  comments, its option D, for the shell README.
- **Related:**
  - `plans/follow-ups/changed-files-have-no-length-check.md`: the blocked
    wider fix D. This item is a current case of its class.
  - `plans/follow-ups/rebuild-restores-refused-usage.md` and
    `plans/follow-ups/disconnected-request-loses-probe-verdict.md`: the same
    code. Their fixes change rebuild reuse and the publication of a probe
    verdict, which the README restates at lines 52-54, 167-169, and
    263-265. Write their mechanics as doc comments, or the README passes 300
    lines again.
  - `plans/follow-ups/probe-recovery-pages-disagree.md`: a shared wider fix.
    Both items come from copies of the probe verdict rule on several pages.
    Neither item waits for the other.
  - `plans/follow-ups/usage-keeps-the-first-render.md` and
    `plans/follow-ups/hosted-document-checks-probe-twice.md`: the same code.
    Both change `Renders::settle` and name `backend_render.rs`, but not the
    README or `code.md`. With C, the rule has its one home where they look.
  - `plans/follow-ups/same-route-waits-hold-workers.md`: the same text. It
    changes how callers run `Renders::settle` under the render gate, which
    the README restates at lines 159-161. With C, that rule lives in the doc
    comments of `backend_render.rs`, where that item changes the code.
  - `plans/follow-ups/probe-recovery-publishes-incomplete-comparison.md`: a
    weak link. Its fix can change the recovery that the "Key Code" entry at
    `README.md:269-271` describes.
  - `plans/follow-ups/cli-and-model-readmes-pass-300-lines.md`: the same
    class, for two other crate READMEs that the same branch grew.
- **Recommendation:** C. The `documentation` skill puts mechanics in the
  code, and the other items that change `Renders::settle` name only
  `backend_render.rs`, so C keeps the one copy that a later change finds. D
  best protects the codebase, but it waits for the user.
- **Action:** fix after merge, apply C, because this review ran after the
  second fix round and the finding is not critical.
