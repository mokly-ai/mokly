# Seven copies of the detail view match rule

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`,
  outside the scope of its review, from the check of finding 3. Updated on
  2026-12-02, when commit `a8126228f` of the branch
  `calummoore/comparison-copies-by-reference-nvrk` added a seventh copy.
- **Location:** `crates/mokly-static/src/assembly_views.rs:137`,
  `crates/mokly-static/src/comparison_files.rs:158-161`,
  `crates/mokly-compare/src/projection_removed.rs:97`,
  `crates/mokly-compare/src/projection_detail.rs:59`,
  `crates/mokly-compare/src/projection_inputs.rs:29`,
  `crates/mokly-server/src/evidence.rs:130`,
  `crates/mokly-server/src/replacement.rs:50`.
- **Reason:** The fix reaches `mokly-compare`, `mokly-server`, and
  `mokly-model`, and the branch that found it only moved the assembly copy.

- **Terms:**
  - Detail view: one view of an entry in its entry detail file, `DetailView` in
    `crates/mokly-model/src/public_detail.rs`, keyed by viewport and colour
    scheme. Its `viewport` is a `Viewport`. It holds the view's usage and
    evidence.
  - Usage: the component instances, slots, and ranges that the viewer reads to
    inspect a rendered view.
- **Background:** Seven places find a detail view by comparing the viewport
  and the colour scheme with their own closure, for example
  `Some(view.viewport) == plan.viewport && view.color_scheme == plan.color_scheme`.
  Four attach usage or evidence (`assembly_views.rs`,
  `projection_removed.rs`, `evidence.rs`, `replacement.rs`), one fills a
  parallel evidence vector by index (`projection_detail.rs:58`), and one only
  reads the usage (`projection_inputs.rs:28-32`). The seventh sets the
  `sameDocument` marker in `same_document`, at
  `crates/mokly-static/src/comparison_files.rs:158-161`. Commit `a8126228f`
  added it on 2026-12-02. It unwraps the plan's viewport at line 138 and then
  compares `view.viewport == viewport`. The plan, the document key,
  and `RenderRoute` hold `Option<Viewport>`. A two-axis key already exists as
  `ViewKey` in `crates/mokly-compare/src/comparison_types.rs:22`, and
  `mokly-model` has another `ViewKey` at `crates/mokly-model/src/projection.rs:23`.
  The same axis match also runs on other view types:
  `crates/mokly-compare/src/projection_index.rs:89-90`,
  `crates/mokly-compare/src/projection_context.rs:122-123`, and
  `crates/mokly-server/src/render_request.rs:123`.
- **Problem:** The rule that names a view is copied seven times. A new view axis
  must change every copy. A missed copy attaches usage or evidence to the
  wrong view, or the seventh copy marks the wrong view with `sameDocument`.
  The writer then skips the before snapshot of the route that it compared,
  at `crates/mokly-static/src/comparison_files.rs:48-68`. So the comparison
  of the row can fail, or a before pane can show the current page. Both
  break the "exactly when" rule of
  `docs/protocol/mokly-shell-delivery.md:145-151`.
- **Impact if no action:** The next view axis risks inspection data on the
  wrong view, a failed comparison, or a before pane that hides a change, and
  each new caller adds a copy. The seventh copy raises the harm of a missed
  copy from wrong inspection data to a wrong comparison, so the severity is
  Medium. It is not High, because no copy is wrong today: the harm needs a
  later change that adds a view axis and misses a copy.
- **Root question:** How does each caller find the detail view of a rendered
  view by one rule?
- **Options:**
  - **A.** Keep the copies. Cost: none now, a risk at the next axis. Effort:
    Small.
  - **B.** Add one method in `mokly-model`,
    `EntryDetailV4::view_index(viewport, color_scheme)` with an
    `Option<Viewport>` viewport, that returns the position, and move the seven
    callers to it. Callers that need a reference index the vector. Cost: it
    leaves the matches on other view types. Effort: Small.
  - **C.** Add a shared view-axes key type in `mokly-model` (not named
    `ViewAxes`, which `crates/mkc-mokly-contract/src/index_records.rs:10`
    uses) that the plan, the document key, the detail view, and the other view
    types expose, and match on it everywhere, including the three other
    matches. A new axis then changes the type once. Cost: it touches the
    public `ViewKey` types of two crates. Effort: Medium.
- **Left out:** A lint against the closure, because a shared key removes the
  copies.
- **Wider fix:** C, because a new axis then changes one type and every match
  follows.
- **Previous examples:** None found of a missed copy. The copies themselves are
  the evidence.
- **Related:**
  - `plans/follow-ups/removed-detail-usage-restore.md`: it changes
    `projection_removed::details`, which holds the match at line 97.
  - `plans/follow-ups/cloud-contract-types-use-mokly-model.md`: option C adds a view-axes type in `mokly-model` beside the contract types that item replaces.
  - `plans/follow-ups/contract-view-pairs-type.md`: it builds on the contract `ViewAxes` type, beside the type of option C.
  - `plans/follow-ups/capture-restores-skip-cancel-check.md`: its option A adds a cancellation check before the reads of `projection_removed::details` and `projection_inputs::append`, beside the matches of those loops. Neither item waits for the other.
  - `plans/follow-ups/unread-comparison-snapshots.md`: its options B and D change `same_document`, which holds the seventh copy, and its option B keys its snapshot rule to the `sameDocument` marker that this copy sets. Neither item waits for the other.
- **Recommendation:** C. It is the structural fix and is not blocked, and it
  covers the matches on other view types that B leaves.
- **Action:** fix after merge, apply C, because it reaches crates outside the
  branch that found it.
