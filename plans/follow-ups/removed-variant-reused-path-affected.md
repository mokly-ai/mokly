# Workspace projection reads entry facts by path alone

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, reported by the implementation work of branch
  `calummoore/smaller-json-milestone-7-family-files-jxf1`, outside its scope.
- **Location:**
  - `crates/mokly-compare/src/projection_context.rs:41-57`: the metadata map,
    which merges both sides, the classification map and the removed set of
    `Context::new`, each keyed by path alone.
  - `crates/mokly-compare/src/projection_context.rs:78` and `:97`:
    `comparison_kind` and `can_compare`, which take the side of an entry from
    the removed set.
  - `crates/mokly-compare/src/projection_workspace.rs:63-90`: the
    classification, the parent and the affected rows that
    `WorkspaceProjection::workspace` reads by path.
  - `crates/mokly-compare/src/projection_affected.rs:39-76`: the consumer set
    and the related components of the affected index, keyed by the path of
    each link target.
  - `crates/mokly-compare/src/projection_inputs.rs:79-83`: `variant_path` of
    an input change, which reads the merged map.
  - `crates/mokly-compare/src/move_candidates.rs:198-218`: `finish`, which
    drops a removed entry whose path a current entry reuses.
  - `crates/mokly-compare/src/snapshots.rs:45-55`: the removed entries of a
    native snapshot.
- **Reason:** A native comparison reaches the defect only through a rare
  moved parent, and the code is on `origin/main`, outside the branch that
  found it.

- **Source:** Implementation.
- **Category:** Product bug.
- **Terms:**
  - **Comparison result:** `ComparisonResult` in
    `crates/mokly-compare/src/comparison_types.rs:77`. It holds the base and
    head catalogues, the pairing of their entries, the classifications and
    the snapshot of removed entries.
  - **Historical file:** the detail file of one removed entry inside a
    comparison generation. Its entry carries a `snapshotId`.
  - **Affected rows:** the usage rows of the consumers that a changed
    component affects. A component variant shows the rows of its parent.
  - **Side:** the base or the current catalogue of a comparison. A removed
    entry exists only on the base side.
  - **`Lookup`:** the entry lookup in `crates/mokly-compare/src/lookup.rs`. It
    keys each side apart, by kind and path, and it follows accepted moves.
- **Background:**
  - The branch-point lookup contract makes the side explicit.
    `docs/protocol/mokly-branch-point-lookup.md:33-35` says that the
    reference side must be explicit, and that consumers must not guess it
    from the path. Lines 10-14 say that an identity is a path and its kind,
    and that another kind at the same path never matches. Lines 18-25 say
    that the `variantOf` of a removed variant resolves first through an
    accepted move pair.
  - `Context::new` keys three facts by path alone, at
    `crates/mokly-compare/src/projection_context.rs:41-57`:
    - One metadata map of both sides. It chains the base entries, then the
      current entries, so for a shared path it keeps the current entry.
    - One classification map. `EntryClassification.path` is the "Current
      path, or selected removed path", at
      `crates/mokly-compare/src/comparison_types.rs:51`. For a shared path,
      the map keeps the classification that `result.entries` lists last.
    - The set of removed paths. `comparison_kind` and `can_compare` treat an
      entry as removed when this set holds its path, at lines 78 and 97.
  - `WorkspaceProjection::workspace` reads these maps by path, at
    `crates/mokly-compare/src/projection_workspace.rs:63-90`. The
    classification sets `comparisonEligible` and the input changes. The
    metadata gives the parent: the `variant_of` of the entry, or the path
    itself. `affected` then takes the rows of that parent, or `[]`, at lines
    88-90.
  - The affected index keys its consumer set and its related components by
    the path of each link target, at
    `crates/mokly-compare/src/projection_affected.rs:39-76`. The related
    components name every consumer of an affected use. The consumer set holds
    only each consumer with an eligible affected use, by the one decision at
    `:40-57`. That decision reads the view that `Context::shown_view`, at
    `crates/mokly-compare/src/projection_context.rs:101-117`, finds by path
    in the classification map and the removed set. Each target already knows
    its side, from its `removed` flag. The index keys its rows by the
    `changedComponentId` of each review record, at lines 124-127. For
    a moved component, the comparison sets that id to the current path, at
    `crates/mokly-compare/src/affected.rs:80-84`.
  - The same merged map gives `variant_path` of an input change, at
    `crates/mokly-compare/src/projection_inputs.rs:79-83`. It also gives the
    titles of changed components and of instances, at
    `crates/mokly-compare/src/projection_affected.rs:68-73` and
    `crates/mokly-compare/src/projection_inputs.rs:70-76`.
  - Static output and Serve run this projection for the historical files of
    removed screens and components, in `Output::append` at
    `crates/mokly-static/src/comparison_output.rs:50-53` and in `prepare` at
    `crates/mokly-server/src/comparison_metadata.rs:33`, on 2026-12-08. They
    run it for the current files in `Projections::run` at
    `crates/mokly-static/src/comparison_details.rs:78`, which
    `comparison_details::project` schedules from
    `crates/mokly-static/src/assembly.rs:236-239`, and in `inputs` at
    `crates/mokly-server/src/changes_detail.rs:102-110`.
  - The native comparison never gives both sides one path. `finish`, at
    `crates/mokly-compare/src/move_candidates.rs:198-218`, keeps a removed
    entry only when no current entry has its path, ignoring ASCII case.
    `snapshots::create` keeps only the removals of the pairing, at
    `crates/mokly-compare/src/snapshots.rs:45-55`. `ComparisonResult` has
    public fields, and tests build results by hand. So only a result from
    another producer can hold such a removal.
  - Example of a shared path: a comparison result holds the removed variant
    `button/legacy`, a current page at that path, and an affected row of the
    base parent `button` for `checkout`. The file of `button/legacy` then
    gets `affected: []`. Its classification is the one that `result.entries`
    lists last.
  - Example of a moved parent: the test
    `parent_moves_claim_same_slug_variants_and_preserve_removed_parent_titles`,
    at `crates/mokly-compare/tests/move_engine_tests.rs:52`, moves `card` to
    `new-card` and removes `card/two`. When `new-card` also changes and
    affects a consumer, its rows sit under `new-card`. The file of `card/two`
    looks them up under `card` and gets `affected: []`. A read of the code
    shows this case. No test runs it.
  - Other readers already keep the sides or the kinds apart. `Lookup` keeps
    one map for each side, at `crates/mokly-compare/src/lookup.rs:33-40`.
    `Lookup::parent` resolves the parent of a variant from the variant's own
    side, through accepted moves, at `:129-154`. `projection_index::apply`
    keys the classifications by kind and path, at
    `crates/mokly-compare/src/projection_index.rs:31-35`.
  - `origin/main` has the same maps.
- **Problem:** The projection reads the facts of an entry by path alone,
  without its side. So the historical file of a removed variant can get
  `affected: []` in place of the rows of its parent. This happens when a
  current entry reuses the path of the variant, and when the parent moved.
- **Impact if no action:** Such a removed variant shows no consumer that the
  change affects, and it can show the eligibility of another entry. A
  reviewer can then miss a consumer that the change affects.
- **Root question:** How does the projection give each file the facts of its
  own entry and side, also when two sides share a path or a parent moves?
- **Options:**
  - **A.** Read the parent of a removed variant from the base side. `Context`
    keeps the base metadata beside the merged map.
    `WorkspaceProjection::workspace` takes `variant_of` from it when the
    detail is a removed entry, which its `entry.snapshot_id` shows. Cost: the
    classification map, the removed set and the affected index keep the gap,
    and a moved parent still loses its rows. Effort: Small.
  - **B.** Take the side of each entry from the entry itself, and read each
    of its facts from that side. Effort: Medium.
    - A detail whose `entry.snapshot_id` is set is a removed entry and reads
      the base side. Every other detail reads the current side.
    - `Context` keys its maps with one key type that holds the side and the
      path, so a new map needs a side too. A classification takes its side
      from its pair. `result.entries` and `result.pairing.entries` hold one
      record for each pair, in the same order, as `review_projection::entries`
      relies on at `crates/mokly-compare/src/review_projection.rs:22`.
    - `comparison_kind` and `can_compare` take the side from the entry, not
      from a match in the removed set.
    - The parent comes from `Lookup::parent`, called with the variant's own
      destination: its removed record, or its current entry. It follows
      accepted moves, as the branch-point lookup contract requires. The
      projection already builds a `Lookup` in `References::new`, at
      `crates/mokly-compare/src/projection_reference.rs:34-42`.
    - The affected index keys its consumers and related components by side
      and path, from the `removed` flag of each link target.
    - The title lookups keep their present order, the current side first,
      then the base side.
    - Add tests with the two examples of the Background. Run the shared path
      once with each order of its two classifications in `result.entries`.
  - **C.** B, with the parent of each entry and side stored once with the
    pairing result. `Lookup`, the review projection in
    `crates/mokly-compare/src/review_projection.rs` and the workspace
    projection read it there, as option C of
    [shared-component-counterpart-map.md](./shared-component-counterpart-map.md)
    asks. Cost: it reaches the pairing, `Lookup` and the review projection.
    Effort: Large, because C holds the whole option C of that item, which
    that item grades Medium, and the side keys of B.
- **Left out:**
  - Change nothing: it fails the goal. The contract requires an explicit
    side, and a moved parent loses its rows in a native comparison.
  - A rejection of a comparison result whose removed entries reuse a current
    path: it is a new rejection, which needs the user. It also gives no rows.
  - A move detector that keeps same-path removals: it changes which removed
    entries Changes publishes, and it does not fix the lookup.
  - Keys of kind and path, as `projection_index::apply` uses: they separate
    the removed variant and the current page of the example. They fail the
    goal for two entries of one kind, and they do not follow moves.
  - A side on the changed component of each review record: the review names
    it by path alone, as `changedComponentId`. So a removed and a current
    component at one path share one record before the projection runs. It
    changes the review format, and the native pairing never gives both sides
    one path.
- **Wider fix:** B. Each reader then takes the side from the entry that it
  projects, and the key type of the context needs a side for each new map.
  The rows stay keyed by the changed component, for the reason under
  **Left out**.
- **Previous examples:**
  [shared-component-counterpart-map.md](./shared-component-counterpart-map.md)
  records other parent and counterpart lookups by path text in the
  comparison projection. It names the same risk: a path shared by two entry
  kinds can attach a variant to the wrong parent.
- **Related:**
  - [shared-component-counterpart-map.md](./shared-component-counterpart-map.md):
    the same class, and a shared wider fix under C here. Its option C stores
    typed parents and counterparts once in the pairing result. C here reads
    the parent of each entry from that record.
  - [removed-component-unproven-empty-lists.md](./removed-component-unproven-empty-lists.md):
    the same function and the same lists. That item decides whether a screen
    or component file carries its lists at all, current files included. This
    item decides which side gives the facts that fill them. Both recommended
    options change `WorkspaceProjection::workspace`, so one branch can carry
    both, or the later fix adapts to the earlier one.
  - [unread-comparison-snapshots.md](./unread-comparison-snapshots.md): its
    options B and C keep before snapshots by the row flag
    `workspace.comparisonEligible`. `eligible` sets that flag from
    `can_compare`, a function that this item
    changes. Neither item waits for the other.
  - [shown-view-rule-has-two-copies.md](./shown-view-rule-has-two-copies.md):
    the same code. `eligible` and the eligibility decision at
    `crates/mokly-compare/src/projection_affected.rs:40-57` read `can_compare`, which
    this item changes. Its option D adds the shown views of each consumer to
    the one eligibility decision that fills the consumer set, which this item
    keys by path.
    The branch that lands second keeps the fix of the first. Neither item waits for the other.
  - [input-changes-from-view-comparison.md](./input-changes-from-view-comparison.md):
    the same function, a weak link. Its option B moves the titles and the
    variant path of `crates/mokly-compare/src/projection_inputs.rs:70-76`
    and `:79-83` into a record of carried changes. The branch that lands
    second keeps the fix of the first. Neither item waits for the other.
  - [component-variants-copy-family-controls.md](./component-variants-copy-family-controls.md): a weak link, the same file at other lines. Its option D changes the change snapshot at `crates/mokly-compare/src/snapshots.rs:167-175`, beside lines 45-55 here. Neither item waits for the other.
  - [enclosing-component-rows-borrow-other-uses.md](./enclosing-component-rows-borrow-other-uses.md): the same code. Its options B, C and D change which uses fill the related components of `crates/mokly-compare/src/projection_affected.rs:61-76`, which this item keys by side as well as by path. The branch that lands second keeps the fix of the first. Neither item waits for the other.
  - [affected-link-rule-omits-removed-component-views.md](./affected-link-rule-omits-removed-component-views.md): a weak link, the same code. That item records that the eligibility decision at `crates/mokly-compare/src/projection_affected.rs:40-57` makes a Removed view of a component eligible, at `:50`, while the Affected link rule of `docs/protocol/mokly-changes-controls.md` names no Removed view. Neither item waits for the other.
- **Recommendation:** B. It follows the side rule of the branch-point lookup
  contract in every reader of the projection, and it fixes the moved parent,
  while A fixes only the parent of a shared path. C adds the shared parent
  record of `shared-component-counterpart-map.md`, which that item can bring
  later.
- **Action:** fix after merge, apply B, because a native comparison reaches
  the defect only through a rare moved parent, and the code is on
  `origin/main`.
