# Six copies of the detail view match rule

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`,
  outside the scope of its review, from the check of finding 3. Updated on
  2026-12-02, when commit `a8126228f` of the branch
  `calummoore/comparison-copies-by-reference-nvrk` added a seventh copy.
  Updated again on 2026-12-02, when round 2 of the review of that branch
  replaced the seventh copy with a match by route, so six copies remain.
- **Location:** `crates/mokly-static/src/assembly_views.rs:173-175`,
  `crates/mokly-compare/src/projection_removed.rs:124-126` (`details_with`),
  `crates/mokly-compare/src/projection_detail.rs:58-60` (`Evidence::entry`),
  `crates/mokly-compare/src/projection_inputs.rs:38-40` (`append`),
  `crates/mokly-server/src/evidence.rs:183-184` (`write_usage`),
  `crates/mokly-server/src/replacement.rs:51` (`reuse_usage`).
- **Reason:** The fix reaches `mokly-compare`, `mokly-server`, and
  `mokly-model`, and the branch that found it only moved the assembly copy.

- **Terms:**
  - Detail view: one view of an entry in its entry detail file, `DetailView` in
    `crates/mokly-model/src/public_detail.rs`, keyed by viewport and colour
    scheme. Its `viewport` is a `Viewport`. It holds the view's usage and
    evidence.
  - Usage: the component instances, slots, and ranges that the viewer reads to
    inspect a rendered view.
- **Background:**
  - Six places find a detail view by comparing the viewport and the colour
    scheme with their own closure, for example
    `Some(view.viewport) == plan.viewport && view.color_scheme == plan.color_scheme`.
    Four attach usage or evidence (`assembly_views.rs`,
    `projection_removed.rs`, `evidence.rs`, `replacement.rs`), one fills a
    parallel evidence vector by index (`projection_detail.rs:58`), and one
    only reads the usage (`projection_inputs.rs:38-40`). The plan,
    `DocumentPlan` in `crates/mokly-graph/src/types.rs`, holds
    `Option<Viewport>` at line 46, and `RenderRoute` holds it at
    `crates/mokly-server/src/evidence.rs:29`. The document key, `DocumentKey`
    at `crates/mokly-model/src/public_detail.rs:49`, holds only the color
    scheme axis. A two-axis key
    already exists as `ViewKey` in
    `crates/mokly-compare/src/comparison_types.rs:24`, and `mokly-model` has
    another `ViewKey` at `crates/mokly-model/src/projection.rs:20`. The same
    axis match also runs on other view types:
    `crates/mokly-compare/src/projection_index.rs:94-95`,
    `crates/mokly-compare/src/projection_context.rs:111-112`, and
    `crates/mokly-server/src/render_request.rs:127`.
  - `same_document`, in `crates/mokly-static/src/comparison_files.rs`, sets
    the `sameDocument` marker on a view and lets the writer, `BeforeFiles` in
    `crates/mokly-static/src/comparison_pass_files.rs`, skip the before
    snapshot of that view. It uses byte equality from the comparison facts
    without reading the head document. On 2026-12-02 commit `a8126228f` of
    the branch `calummoore/comparison-copies-by-reference-nvrk` gave it a
    seventh copy of the axis match. A fix later that day on the same branch
    replaced it, before pull request #667 merged the branch.
    At `crates/mokly-static/src/comparison_files.rs:95-97`, `same_document`
    finds the view whose `routes::view` address equals the planned route.
  - That route names the before file that the writer skips, and the viewer
    derives the same address for the view. So the marker and the skipped
    file name one view by construction. A new axis that changes
    `routes::view` makes the compiler flag that call. The route match is not
    a copy of the rule, and a fix here keeps it.
- **Problem:** The rule that names a view is copied six times. A new view axis
  must change every copy, and a missed copy attaches usage or evidence to the
  wrong view.
- **Impact if no action:** The next view axis risks usage or evidence on the
  wrong view, so the Usage panel or the Changes evidence would describe a
  sibling view, and each new caller adds a copy. No pane, snapshot, or
  `sameDocument` marker depends on these copies, no copy is wrong today,
  and the harm needs a later change that adds a view axis, so the severity
  is Low.
- **Root question:** How does each caller find the detail view of a rendered
  view by one rule?
- **Options:**
  - **A.** Keep the copies. Cost: none now, a risk at the next axis. Effort:
    Small.
  - **B.** Add one method in `mokly-model`,
    `EntryDetail::view_index(viewport, color_scheme)` with an
    `Option<Viewport>` viewport, that returns the position, and move the six
    callers to it. Callers that need a reference index the vector. Cost: it
    leaves the matches on other view types. Effort: Small.
  - **C.** Add a shared view-axes key type in `mokly-model` (not named
    `ViewAxes`, which `crates/mkc-mokly-contract/src/index_records.rs:10`
    uses) that the plan, the document key, the detail view, and the other view
    types expose, and match on it everywhere, including the three other
    matches. A new axis then changes the type once. Cost: it touches the
    public `ViewKey` types of two crates. Effort: Medium.
- **Left out:**
  - A lint against the closure, because a shared key removes the copies.
  - Match by route at every caller, as `same_document` does. A moved or
    removed entry has a before route and an after route, so each caller in
    `mokly-compare` would have to pick one. B is better on every point,
    because it needs no such choice.
- **Wider fix:** C, because a new axis then changes one type and every match
  follows.
- **Previous examples:** None found of a missed copy. The copies themselves are
  the evidence.
- **Related:**
  - `plans/follow-ups/removed-detail-usage-restore.md`: it changes
    `projection_removed::details`, whose helper `details_with` matches the
    view at lines 124-126 before it copies the usage.
  - `plans/follow-ups/cloud-contract-types-use-mokly-model.md`: option C adds a view-axes type in `mokly-model` beside the contract types that item replaces.
  - `plans/follow-ups/contract-view-pairs-type.md`: it builds on the contract `ViewAxes` type, beside the type of option C.
  - `plans/follow-ups/unread-comparison-snapshots.md`: its options B and D change `same_document`, and its option B keys its snapshot rule to the `sameDocument` marker that `same_document` sets by the route match. A change there keeps that match. Neither item waits for the other.
  - `plans/follow-ups/input-changes-from-view-comparison.md`: its options B and C change the loop of `projection_inputs.rs` that holds the match at lines 38-40, which B and C here move. Neither item waits for the other.
  - `plans/follow-ups/pass-holds-head-usage-until-closing.md`: the same code. Its option B moves the match of `apply_usage` in `assembly_views.rs` into the view pass, where it fills each detail view as the pass stages its page. Neither item waits for the other.
  - `plans/follow-ups/pass-writer-repeats-equality-check.md`: the same function. Its options B and D remove the `equal_bytes` parameter of `comparison_files::same_document`, whose route match a change here keeps. Neither item waits for the other.
  - `plans/follow-ups/head-only-builds-view-pass.md`: a weak link, the same code. The page writes of head-only builds call `apply_usage`, whose match this item cites at `assembly_views.rs:173-175`, and step 3 there moves those writes into the view pass. A Changes build still calls it through `apply_staged_usage`. Neither item waits for the other.
  - [serve-copies-unchanged-family-members.md](./serve-copies-unchanged-family-members.md):
    the same function, `write_usage` at
    `crates/mokly-server/src/evidence.rs:179-193`, a weak link. That item
    removes the copy of unchanged family members, which is independent of
    the view match here. Neither item waits for the other.
  - [ordered-results-helper.md](./ordered-results-helper.md): a weak link, the same file. Its option B moves the `Reads` store of `crates/mokly-static/src/assembly_views.rs` onto a shared stream helper, beside the functions that this item changes. Neither item waits for the other.
  - [component-variants-copy-family-controls.md](./component-variants-copy-family-controls.md): a weak link, the same function, Serve's `validate_with` in `crates/mokly-server/src/render_request.rs`. This item moves the view match at line 127, and option C of that item removes the parent lookup at lines 134-141. Neither item waits for the other.
  - [shown-view-rule-has-two-copies.md](./shown-view-rule-has-two-copies.md): a weak link, the same function. Its option D adds one shared rule of shown views to `Context::shown_view` of `crates/mokly-compare/src/projection_context.rs`, or to the decision that reads it. That function holds the copy of the view match at lines 111-112 here. The branch that lands second keeps the fix of the first. Neither item waits for the other.
- **Recommendation:** C. It is the structural fix and is not blocked, and it
  covers the matches on other view types that B leaves.
- **Action:** fix after merge, apply C, because it reaches crates outside the
  branch that found it.
