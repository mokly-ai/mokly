# Screen and component files publish unproven usage lists

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, reported by the implementation work of branch
  `calummoore/smaller-json-milestone-7-family-files-jxf1`, outside its scope.
- **Location:**
  - `crates/mokly-compare/src/projection_removed.rs:152-166`: `workspaces`,
    which gives every removed screen and component empty lists.
  - `crates/mokly-compare/src/affected.rs:60-63`: `collect`, which skips a
    usage view that is not ready.
  - `crates/mokly-compare/src/projection_workspace.rs:107-115`: the affected
    rows that current and historical files take.
  - `crates/mokly-model/src/projection_usage.rs:103-114`: the readiness check
    of the current lists, which reads only the current views.
  - `crates/mokly-model/src/detail_encoding.rs:113-127`, `:164-178` and
    `:229-230`: the encoder, which writes both lists from the workspace.
  - `crates/mokly-static/src/comparison_output.rs:44`, `:49` and `:50-53`,
    the calls of `projection_removed::details_from_usage`,
    `projection_removed::workspaces` and `WorkspaceProjection::apply` in
    `Output::append`, and
    `crates/mokly-server/src/comparison_metadata.rs:31-33`: the callers for
    historical files.
  - `crates/mokly-static/src/assembly.rs:229-233` and
    `crates/mokly-server/src/changes_detail.rs:101-110`: the callers for
    current files.
  - `docs/protocol/mokly-live-evidence.md:87-92` and
    `docs/protocol/mokly-entry-details.md:134-138`: the rule.
- **Reason:** No native comparison gives a view usage that is not ready, so
  only a hand-built comparison result shows the case, and the code is on
  `origin/main`.

- **Source:** Implementation.
- **Category:** Product bug.
- **Terms:**
  - **Historical file:** the detail file of one removed entry inside a
    comparison generation, which `detail_encoding::historical` encodes.
  - **Usage lists:** `usedBy` and `affected` in the head of a screen or
    component file. Each holds the usage rows of consumers.
  - **Workspace:** the comparison fields of an entry, `Workspace` in
    `crates/mokly-model/src/public_detail.rs`. The encoder writes both usage
    lists from the workspace of the parent.
  - **Unavailable usage:** `CatalogueUsage::Unavailable`, the usage of a view
    whose usage records are not available.
- **Background:**
  - The rule: a screen or component file omits its usage lists until every
    input of the lists is proven. Until then, its entries also omit their
    workspace. Pending or unavailable consumer usage cannot prove a complete
    list. One unavailable view keeps every Used by list unavailable.
    Sources: `docs/protocol/mokly-live-evidence.md:87-92` and
    `docs/protocol/mokly-entry-details.md:134-138`. `origin/main` states the
    same rule for its per-entry details, in the section "Workspace evidence"
    of `docs/protocol/mokly-live-evidence.md`.
  - The affected evidence is the union of the base and head usage, under
    `docs/protocol/mokly-component-review.md:74`. So each base view is an
    input of each `affected` list.
  - Static output builds the historical details with
    `projection_removed::details_from_usage`, which reads the before usage
    that the view pass kept. Serve builds them with
    `projection_removed::details`. Both then call
    `projection_removed::workspaces`, then the workspace projection. See
    `append` in `crates/mokly-static/src/comparison_output.rs:44`, `:49` and
    `:50-53`, and `crates/mokly-server/src/comparison_metadata.rs:31-33`.
  - `details` renders each historical view, and a render failure fails the
    command, at `crates/mokly-compare/src/projection_removed.rs:115`.
    `details_from_usage` reads the usage of each view from the view pass, at
    line 113. Both fail when the usage of a view is missing, at lines
    121-123, and copy the usage into its view, at line 127.
  - `workspaces` gives each removed screen and component a workspace with
    `used_by: Some(Vec::new())` and `affected: Some(Vec::new())`, at lines
    157-163. It checks no input. Its doc comment says "Initialize comparison
    workspaces after historical usage has been proved."
  - For current details, `projection_usage::workspaces` gives the workspaces
    only when every view of every current detail has ready usage, at
    `crates/mokly-model/src/projection_usage.rs:103-114`. It reads no base
    view. Static output calls it at `crates/mokly-static/src/assembly.rs:229`,
    and Serve calls it at `crates/mokly-server/src/changes_detail.rs:101` and
    in `settled_workspaces`, at `crates/mokly-server/src/evidence.rs:102-118`.
  - `affected::collect` skips each usage view that has no instances, at
    `crates/mokly-compare/src/affected.rs:60-63`. `InstanceLink::of`, at
    `crates/mokly-compare/src/comparison_views.rs:62-65`, gives no instances
    for usage that is not `CatalogueUsage::Ready`.
    The skip adds no row and leaves no sign. The comparison pushes one usage
    view for each side of each pair, at
    `crates/mokly-compare/src/comparison_consumer.rs:226-239`, and it passes
    them all to `collect`, at `crates/mokly-compare/src/comparison_closing.rs:94`
    and `:112-113`.
  - `WorkspaceProjection::workspace` then sets `affected` to the rows of the
    parent, or to `[]`, at
    `crates/mokly-compare/src/projection_workspace.rs:113-115`, from the
    parent that it finds at `:107-111`. It does this for
    current and historical details alike. Static output runs it for the
    current files through `self.projection.workspace` at
    `crates/mokly-static/src/comparison_details.rs:78`, and
    Serve at `crates/mokly-server/src/changes_detail.rs:103-110`.
  - The encoder writes `usedBy` and `affected` from the workspace of the
    parent, at `crates/mokly-model/src/detail_encoding.rs:164-178` and
    `:229-230`. A workspace with both lists gives a file with both lists.
  - No native comparison gives a view usage that is not ready. The graph
    composes every document with ready usage, at
    `crates/mokly-html/src/composition.rs:218` and
    `crates/mokly-graph/src/rendering.rs:42`. Only a hand-built
    `ComparisonResult`, or a test double of `RenderGeneration`, gives a
    comparison view pending or unavailable usage.
  - Examples:
    - The removed screen `checkout` used the removed component `button`, and
      the only view of `checkout` has unavailable usage. The historical file
      of `button` publishes `usedBy: []` and `affected: []`.
    - The kept screen `checkout` used the changed component `button` only on
      the base side, and that base view has unavailable usage. The current
      file of `button` publishes `affected: []`, because its only row came
      from that base view.
- **Problem:** A screen or component file can publish usage lists that
  nothing proves. A historical file gets both lists with no check of its
  views, and a current file takes `affected` rows that skip each base view
  that is not ready. Both happen with no sign, where the rule requires the
  file to omit its workspace and both lists.
- **Impact if no action:** The viewer shows a proven zero-consumer result, or
  a short Affected list, for a component whose consumers are unknown. A
  reviewer can then miss a consumer that the change affects.
- **Root question:** How does a screen or component file carry usage lists
  only when every input of the lists is proven?
- **Options:**
  - **A.** Apply the readiness rule of the current lists to the historical
    lists. `projection_removed::workspaces` gives no workspace to any removed
    screen or component unless every view of every historical detail has
    ready usage, as `projection_usage::workspaces` does for current details.
    Cost: it checks only the views of the files themselves. A base view that
    is not ready still drops its row from `affected` with no sign, in current
    and historical files. Effort: Small.
  - **B.** Make the affected evidence carry its completeness, and check it
    where both kinds of file take `affected`. Effort: Medium.
    - `affected::collect` records whether it skipped a usage view that is
      not ready. The comparison result keeps that fact with the affected
      consumers.
    - `WorkspaceProjection::workspace` returns no workspace for a screen or
      component when a view was skipped, for current and historical details
      alike. Every such file then omits both lists, as the rule asks when one
      view is unavailable.
    - `projection_removed::workspaces` also requires ready usage on every
      view of every historical detail. Its two callers pass it the
      comparison result.
    - Add tests at the shared projection in `mokly-compare` with the two
      examples of the Background. Static output and Serve call the same
      functions.
    - Cost: a new field of `ComparisonResult`, which test helpers in
      `mokly-cli`, `mokly-static`, `mokly-server` and `mokly-compare` build
      by hand.
- **Left out:**
  - A failure of the command when a comparison view has usage that is not
    ready: it is a new failure, which needs the user. The rule asks the file
    to omit the lists, not the build to stop.
  - Omission of only the list that lacks its proof: the rule ties both lists
    to the workspace. The encoder rejects a workspace with one list, at
    `crates/mokly-model/src/detail_encoding.rs:175-180`.
  - A Changes status of `unavailable` when a comparison view has usage that
    is not ready: B is better on every point. It gives the same proof, and
    only the lists wait, while Changes stays usable.
  - Change nothing: the published files break a rule that stays.
- **Wider fix:** B. The affected evidence then carries its completeness, and
  the one function that writes `affected` for current and historical files
  checks it.
- **Previous examples:** None found. The readiness checks of the current
  lists do not cover the base views. `projection_usage::workspaces` and
  `settled_workspaces` of Serve, at
  `crates/mokly-server/src/evidence.rs:102-118`, read only the current views.
- **Related:**
  - [removed-variant-reused-path-affected.md](./removed-variant-reused-path-affected.md):
    the same function and the same lists. That item decides which side gives
    the facts that fill the lists. This item decides whether a file carries
    them at all. Both recommended options change
    `WorkspaceProjection::workspace`, so one branch can carry both, or the
    later fix adapts to the earlier one.
  - [removed-detail-usage-restore.md](./removed-detail-usage-restore.md): the
    same function. It changes how `projection_removed::details` and
    `details_from_usage` read the usage of each historical view, and A and B
    here check the readiness of that usage. The check must read the value that its fix produces.
  - [input-changes-from-view-comparison.md](./input-changes-from-view-comparison.md):
    a weak link, the same code. Its option B adds a `ComparisonResult` field
    and changes the usage views that reach `affected::collect`. Neither item
    waits for the other.
  - [changes-detail-revision-copies.md](./changes-detail-revision-copies.md):
    the same code and the same cause. The readiness check of
    `projection_usage::workspaces` leaves the workspace of the first Serve
    rebuild after a warm start unset, so no kept family record equals its
    members there, and Serve encodes the family again. Option B here changes
    when a file gets a workspace, so it changes that share test. The change that
    lands second adapts. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    it records the stale lines of the encoder at lines 16 to 17 and 97 to 98
    here, which a later branch fixes. It also records three missing
    **Related** links between this item and
    `revision-slot-found-by-search.md`,
    `serve-copies-unchanged-family-members.md` and
    `size-warning-subject-and-message.md`. Neither item waits for the other.
  - [shown-view-rule-has-two-copies.md](./shown-view-rule-has-two-copies.md):
    the same function: its option D changes the comparison flags of
    `WorkspaceProjection::workspace` at
    `crates/mokly-compare/src/projection_workspace.rs:94-106`, where B here
    changes when a file gets a workspace.
  - [enclosing-component-rows-borrow-other-uses.md](./enclosing-component-rows-borrow-other-uses.md):
    a weak link, the same function. That item reads the evidence that
    `affected::collect` records for each enclosing component, as it is. Its
    option A changes only protocol text. Its option B changes the related
    components. Its options C and D also change the affected rows that the
    projection takes from that evidence. Only B here changes `collect`,
    to add a completeness field to the same evidence. Neither item waits for
    the other.
- **Recommendation:** B. It proves every input of the lists of both kinds of
  file, while A leaves each base view that is not ready out of `affected`
  with no sign.
- **Action:** fix after merge, apply B, because no native comparison gives a
  view usage that is not ready, so only a hand-built comparison result shows
  the case.
