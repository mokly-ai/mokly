# Fifteen build items hold stale pointers

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Outside the scope.
- **Added:** 2026-12-07, from the fresh read-only checks of a docs pass and of
  this item, after the merges of `main` into the branch
  `calummoore/json-data-views-mm0d` (merge commits `f2184ef03`, `f1383b824`,
  and `9f11bc952`, and the docs commit `703e6e87c`): problems outside the
  scope of that pass.
- **Location:** These items under `plans/follow-ups/`, in these slots:
  - `page-write-window-head-of-line.md`: **Background**, **Left out**,
    **Previous examples**, options B and C, and **Recommendation**.
  - `head-only-builds-view-pass.md`: **Reason**, **Action**, **Location** at
    line 6, **Background**, steps 1 (line 63), 2, and 6 of option A, and
    **Related**.
  - `asset-copies-retain-payloads.md`: **Location**, **Background** at lines
    31, 38, and 40, and option A.
  - `rebuild-rehashes-unchanged-resources.md`: **Reason** at line 34,
    **Location**, **Background**, **Left out** at line 266, options A, E, F
    (line 221), and G, and **Related**.
  - `threaded-test-waits-without-exit.md`: **Location** and **Background**.
  - `cancelled-capture-advances-render-count.md`: **Location** at line 6, and
    option A.
  - `default-sidecar-count.md`: **Location** at line 7, **Background**, and
    options B and C.
  - `render-writer-test-waits-without-exit.md:6` and `:37`.
  - `detail-view-match-copies.md:11` and `:101`.
  - `pass-holds-head-usage-until-closing.md:46`.
  - `validation-identity-holds-input-lock.md:20`, `:71`, and `:135`.
  - `follow-up-text-errors-2026-12-03.md:228`.
  - `coalesce-document-composition.md:28`.
  - `sidecar-limit-named-core-count.md:7` and `:47`.
  - `compare-readme-copies-lead-read-rules.md`: its pointer to the section
    "Lead Reads".
  - The **Related** slots of the items in the pairs that **Background** lists,
    and of `scheduler-defaults-hide-missing-forwards.md`.
- **Reason:** The items belong to the build speed and memory work on `main`,
  and several fixes change options that only that work or the user may change.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Line pointer:** a `path:line` code span in a follow-up item that names a
    place in the code or a doc.
  - **View pass:** the build flow of #734, merged on 2026-12-06. Each view goes
    through its reads, its comparison, and its writes in one slot of a window.
    `docs/protocol/mokly-build-pass.md` states it.
  - **Head-only build:** a build without Changes, the comparison with the base
    commit. Since #746, merged on 2026-12-07, the pages say that it runs the
    view pass with no base side, behind a status line.
  - **Head capture:** the step that renders and keeps every head view before
    the writes. Today a head-only build and a build whose Changes are
    unavailable still run it.
  - **Side read limit:** `SideReadLimit` in
    `crates/mokly-compare/src/comparison_read_limit.rs`, which bounds the
    source reads of each side to keep the source root of each sidecar.
- **Background:**
  - On 2026-12-07 a docs pass corrected the protocol pointers that #746 moved
    in three items: the page-write, the head-only, and the asset item. It
    corrected the capture claim that #734 made stale in the rebuild item, and
    it gave the scheduler item four **Related** links. Two fresh checks then
    read each fact of the changed items at the code. They found the facts
    below. Most are in text that the pass did not correct. Two lines that the
    pass rewrote, lines 6 and 63 of the head-only item, keep stale pointers
    too. Each fact holds at commit `703e6e87c`, except two. The facts of
    `rebuild-rehashes-unchanged-resources.md` hold at the merge commit
    `ecf0499a2` of 2026-12-09, and the line of
    `follow-up-text-errors-2026-12-03.md` holds at commit `c2e2c74f1` of the
    same day.
  - Build behaviour that a branch from `main` must re-read, and that most
    facts below depend on:
    - A build that has Changes runs the view pass. A build whose base
      preparation makes Changes unavailable runs it too, by
      `docs/protocol/mokly-build-pass.md:63-65`.
    - The pages say that a build captures no side, and that only Serve
      captures, by `docs/protocol/mokly-comparison-capture.md:9-14`. The code
      still runs the head capture of a head-only build, which the status lines
      of those pages name.
    - Today only `crates/mokly-graph/src/workers.rs:207-210` holds the bound
      of the page write window: twice the worker count.
  - `page-write-window-head-of-line.md`:
    - **Background** and **Left out** say that the open branch
      `calummoore/conductive-serial-work-in-base-prepare-m8mn` deletes the side
      read limit. The body of its commit `47fcf08df` of 2026-12-06 says that it
      restores `SideReadLimit`. At its head `12b748e1a`, of the open pull
      request #690, `comparison_read_limit.rs` is the same as on `main`.
    - **Previous examples** cites `docs/protocol/mokly-comparison-capture.md:44-49`.
      The rejected "bound of twice the window" is now at lines 42-43.
    - Option B names no test. The tests of this stream are
      `two_workers_read_two_views_at_the_same_time`, at
      `crates/mokly-static/src/_tests_/assembly_view_usage_tests.rs:190`,
      `crates/mokly-static/src/_tests_/assembly_views_stop_tests.rs`, and four
      tests in `crates/mokly-static/src/_tests_/assembly_views_tests.rs`. Two
      of them, `writes_documents_in_route_order_when_they_render_out_of_order`
      and `returns_the_earliest_failed_route_whatever_order_the_renders_finish_in`,
      test the route order that the writes in completion order of B change.
    - Option C says "as the head capture does" and gives no source. That rule
      is at `docs/protocol/mokly-comparison-capture.md:35-39`.
    - **Recommendation** B gives no reason that still holds. The item says that
      the head-only work that Cal chose deletes the stream that B fixes. It
      does not say why B comes before that work, or why A is not enough. The
      item waits for the user, so only the user can choose another option.
  - `head-only-builds-view-pass.md`:
    - **Reason** and **Action** wait for the merge of the branch
      `calummoore/screen-capture-optimization-dtjg`. That branch merged as #734,
      commit `ddb4bd310`, on 2026-12-06, and #734 added this item. So no reason
      to wait still holds. The matching **Background** sentence is stale too.
    - "The protocol pages keep today's rules for head-only builds" is false.
      #746 wrote the new rules, each with a status line, into all nine pages
      that its **Done when** names.
    - Line 6 and step 1 of option A, at line 63, cite these lines, which now
      hold other rules:
      - `docs/protocol/mokly-build-pass.md:14-15`, and `:14-17`. Lines 16-19 say
        that every build runs the pass, and the rule for Serve is at lines
        36-39.
      - `docs/protocol/mokly-build-pass.md:34-36`. Lines 63-65 send a build
        whose Changes are unavailable through the view pass.
      - `docs/protocol/mokly-comparison-capture.md:10-13` and `:14-17`. Lines
        9-14 now hold the capture rule above.
      - `docs/protocol/mokly-export.md:130-131`. Lines 133-136 run the strict
        check of `build --strict` in the closing work of every build.
    - So step 1 of option A asks for doc changes that #746 already made. Only
      the removal of the status lines that **Done when** names is left.
    - `docs/protocol/mokly-comparison-capture.md:34-38` is stale. The window
      limit is now at lines 30-34. The line pointer `:60-62` for "the build
      output stays right" is stale too. That rule is now at lines 56-58.
    - The **Related** line on `detail-view-match-copies.md` puts the view match
      of `apply_usage` at `crates/mokly-static/src/assembly_views.rs:179-181`.
      The match is at lines 188-190.
    - Steps 2 and 6 of option A name no test file. The item names
      `tests/static_capture_timing.test.ts` only in **Background** and
      **Related**.
  - `asset-copies-retain-payloads.md`:
    - `WorkingTree::open_stream` is at
      `crates/mokly-catalogue/src/working_tree.rs:152-154`, not `:148-149`.
      Lines 148-150 hold `non_native_paths`, which commit `099f11e26` added on
      2026-12-04.
    - `GitTree::open_stream` is at `crates/mokly-compare/src/git_tree.rs:197-199`,
      not `:200-202`. The cache insert is at lines 190-193, not 193-196. The
      **Location** range `:193-202` starts inside `GitTree::read`, which starts
      at line 146.
    - Option A says "pass the stage writer to `copy_to`". `copy_to` writes into
      a `dyn Write`, and `StageWriter` has no such sink. Its `write_stream`
      reads a `SourceStream`, at `crates/mokly-static/src/stage_writer.rs:92-107`.
      `PreparedAsset`, at `crates/mokly-graph/src/asset_delivery.rs:34-51`,
      already holds the `SourceStream` and the expected digest that
      `write_stream` takes.
    - The comparison copy writes through `PendingComparison`, at
      `crates/mokly-static/src/stage_writer.rs:199-212`. Its only write is
      `write(path, bytes)`, at line 205. It has no streaming write, and option
      A does not say that this writer needs one.
  - `rebuild-rehashes-unchanged-resources.md`:
    - Options A and E give no cost or risk.
    - The lines of `crates/mokly-server/src/comparison_graph.rs` moved down by
      four when #734 added `view_pass_session`. The digest read of the current
      mode is at line 166, not 162, also in **Left out** at line 266.
      `resource_digest` is at lines 228-241, and `closure` is at lines
      245-251. The **Location** range is now `:228-251`.
    - `crates/mokly-graph/src/graph.rs:145` is now line 137, and the
      `ResourcePlan` literal is at line 150. The **Location** range `:145-164`
      is now `:137-157`. The loop is at lines 124-205, not 130-204.
    - `crates/mokly-graph/src/stylesheet_jobs.rs:48-58` and `:50` do not
      exist, and **Reason** at line 34 names that file too. The file has 36
      lines and builds no `ResourcePlan`. The plan of an imported asset is
      built at `crates/mokly-graph/src/imported_assets.rs:99`.
    - `crates/mokly-graph/src/_tests_/stylesheet_text_tests.rs:185` does not
      exist, because the file has 103 lines. `stylesheet_session` is now at
      `crates/mokly-graph/src/_tests_/stylesheet_cache_tests.rs:71`, with its
      literal at line 100.
    - The tests build a `ResourcePlan` in more than "one place".
      `crates/mokly-graph/src/_tests_/stylesheet_links_tests.rs:20` builds one
      too.
    - Option G names the wrong files. G changes `graph.rs` and
      `imported_assets.rs` of `crates/mokly-graph/src`, and two test files, not
      `stylesheet_jobs.rs`. The **Related** line on
      `generated-asset-media-types.md` has the same error.
    - Option F says "the Bundling section", which names no page. It is the
      section "Bundling" of `docs/protocol/mokly-imported-styles.md`, at line
      198, with the sentence that starts at line 216.
  - `threaded-test-waits-without-exit.md`:
    - The eight render writer waits are one line lower than cited. They are at
      `crates/mokly-compare/src/_tests_/render_writer_tests.rs:89`, the startup
      waits at lines 99, 102, and 119, and the state waits at lines 115, 125,
      133, and 135. For example, startup line 118 is `store.resume();`.
    - `Closes` is at `crates/mokly-static/src/_tests_/comparison_details_bases.rs:41`,
      not `:49`. #734 moved it.
  - `cancelled-capture-advances-render-count.md`:
    - Option A gives no cost or risk.
    - **Location** cites `docs/protocol/mokly-terminal-progress.md:31-34`,
      which now describes the phases. The count rule is at lines 81-87, and the
      quoted sentence is at lines 84-85.
  - `default-sidecar-count.md`:
    - **Location** cites `docs/protocol/mokly-sidecar.md:17`, which is now
      about the source root. The rule of the default pool size is at lines
      19-20.
    - Option B cites `docs/protocol/mokly-comparison-capture.md:68-70`, but the
      page has 66 lines. The sentence on the large fixture is at lines 64-66.
    - **Background** puts today's assembly window "under the section Window"
      of `docs/protocol/mokly-build-pass.md`. That section states the window
      of a view pass with no base side. Today's window is the bound in
      `workers.rs` above.
    - Option C says "Only the stop of idle sidecars is new". A build that has
      Changes already ends idle sidecars after the strict check: it calls
      `Pool::release_idle` at `crates/mokly-cli/src/static_build.rs:193-194`
      when preparation returns the views of a pass. A head-only build and Serve
      never call it, so the sentence holds only for them.
  - The same moved lines in eight more items:
    - `render-writer-test-waits-without-exit.md:6` and `:37` cite the same
      eight render writer waits as the threaded item.
    - `detail-view-match-copies.md:11` and `:101`, and
      `pass-holds-head-usage-until-closing.md:46`, cite
      `crates/mokly-static/src/assembly_views.rs:179-181`, now lines 188-190.
    - `validation-identity-holds-input-lock.md:20` and `:71` cite
      `comparison_graph.rs:162`, now line 166. Its line 135 cites `:224-237`,
      now lines 228-241.
    - The **Background** of `follow-up-text-errors-2026-12-03.md`, at line 228,
      cites `comparison_graph.rs:224-237`, now lines 228-241.
    - `coalesce-document-composition.md:28` cites `graph.rs:130-204`. The loop
      is at lines 123-202.
    - `sidecar-limit-named-core-count.md:7` and `:47` cite
      `docs/protocol/mokly-sidecar.md:17`. The rule is at lines 19-20.
    - `compare-readme-copies-lead-read-rules.md` cites the section "Lead
      Reads" at `docs/protocol/mokly-build-pass.md:143-185`. Since #746, the
      section is at lines 181-224.
    - 61 other items cite pages that #746 edited by line number. Nobody checked
      which of them are stale.
  - Pairs of items with a shared cause, file, or fix and no **Related** link.
    Each pair needs a link in both directions:
    - `page-write-window-head-of-line.md` and
      `conductive-cloud-build-time-check.md`, which measures the parallel page
      writes of #639 in `crates/mokly-static/src/assembly_views.rs` that
      options B to D change. Two weak links: `terminal-interrupt-names-no-restores.md`
      names the queued reads of `Reads::run`, at `assembly_views.rs:80-90`, and
      option E of `base-captures-keep-unused-element-maps.md` adds map builds
      to `Reads::run` on the workers of this window.
    - `asset-copies-retain-payloads.md` and
      `css-evidence-skips-frame-documents.md`. Both change the scan of
      `EmbeddedDocuments`: option C there makes one shared function for the
      load rule of nested frames, and option B here needs a reader in chunks.
      Also `base-only-fallback-copies.md`, which changes the fallback of the
      scan that keeps every before snapshot, at
      `crates/mokly-static/src/comparison_embeds.rs:108-121`. A weak link:
      option B of `generated-asset-media-types.md` changes `AssetRead`, which
      option A here uses.
    - `rebuild-rehashes-unchanged-resources.md` and
      `asset-resource-plan-variants.md`, whose option D splits `ResourcePlan`
      into variants, while option G here adds a field to it. Also
      `serve-file-delivery-shutdown.md`, which changes
      `crates/mokly-server/src/authored_assets.rs` and the XXH3 and SHA-256 work
      of each request that options B and D keep across rebuilds. A weak link:
      `capture-own-stylesheet-charge-untested.md` covers the path of a
      compressed own stylesheet at `crates/mokly-compare/src/capture_styles.rs:102`,
      which hashes the CSS again.
    - `scheduler-defaults-hide-missing-forwards.md` and
      `unimock-default-delegation-rule.md`, which records how Unimock runs
      default bodies. Option B of the scheduler item relies on it: the
      defaults `prefetch_tasks` and `capture_parallelism` call other default
      methods, and a default that is called this way never reaches the clause
      of the mock.
    - `threaded-test-waits-without-exit.md` and
      `gate-test-release-order-proof.md`, which does not link back, though the
      threaded item says to change the skill once for both answers. A weak
      link: `fake-store-rule-only-in-review.md` also changes the shared
      `testing` skill.
    - `cancelled-capture-advances-render-count.md` and
      `terminal-interrupt-names-no-restores.md`, which asks which work an
      interrupt cancels, and names the same collection job, at
      `crates/mokly-graph/src/collection_jobs.rs:91`, with its cancellation
      check.
    - `default-sidecar-count.md` and `idle-release-loses-stop-control.md`,
      whose root question is how the pool ends idle processes, which option C
      adds. A weak link: `sidecar-idle-child-retention.md` measures the memory
      that idle sidecars keep.
- **Problem:** Fifteen items about build speed and memory hold line pointers
  that #734 and #746 moved, false claims about merged work, and options that
  name wrong files or a missing sink. Several pairs of items share a cause, a
  file, or a fix with no **Related** link.
- **Impact if no action:** A reader who decides one of these items reads false
  facts. The head-only work looks blocked by a merge that is done, and option A
  of the asset item cannot work as written. A fixer opens wrong lines and
  misses a linked item.
- **Root question:** How do these items give true facts, pointers, and links
  again, at the head of the branch that fixes them?
- **Options:**
  - **A.** Correct only the facts that can mislead a decision or a fix: the
    **Reason** and **Action** of the head-only item, its false claim about the
    pages, its step 1, the claim on the side read limit of the page-write item,
    option A of the asset item, options F and G of the rebuild item, and option
    C of the default-sidecar item. Leave the pointers and the links. Cost:
    readers still open wrong lines. Effort: Small.
  - **B.** Correct every fact that **Background** lists, at the head of the
    fixing branch, and add each listed **Related** link in both directions.
    Read each target again, and name its symbol or its section beside each
    pointer, not a copy of the rule. Add each missing cost or risk. Where a
    recommendation lost its reason, say so, and leave the choice to the user.
    Change an option or an action only where a corrected fact makes it false,
    and say so in the item. Cost: lines can drift again. Effort: Medium.
  - **C.** B, and also check the 61 other items that cite a page that #746
    edited by line number, and the items that cite a file that #734 moved.
    Cost: a long pass over many items, which a class fix of the related items
    would make needless. Effort: Large.
- **Left out:**
  - Change nothing until a branch works on each item. The user decides open
    items from their text, so it fails the goal.
  - Replace each protocol line pointer with a link to its section. That is the
    open question of `follow-up-protocol-pointers-by-section.md`, which waits
    for the user.
  - A test or a lint over item text. The `testing` skill gives plans no test
    apart from the link check, and a new gate needs the user.
- **Wider fix:** None in this item. The class fixes wait for the user in the
  related items: option E of `follow-up-checks-miss-claim-conditions.md` adds a
  rule that a change that moves code updates each item that cites it, and its
  option D adds a script that lists such items.
- **Previous examples:**
  - [follow-up-text-errors-2026-12-03.md](./follow-up-text-errors-2026-12-03.md),
    [follow-up-text-errors-2026-12-02.md](./follow-up-text-errors-2026-12-02.md),
    and
    [follow-up-text-errors-2026-12-01.md](./follow-up-text-errors-2026-12-01.md)
    hold earlier sets of errors in follow-up items.
  - [follow-up-line-references-drift.md](./follow-up-line-references-drift.md)
    holds line pointers that another branch moved.
- **Related:**
  - [follow-up-checks-miss-claim-conditions.md](./follow-up-checks-miss-claim-conditions.md):
    the same class. Its options D and E are the class fix of the stale line
    pointers here. Neither item waits for the other.
  - [follow-up-protocol-pointers-by-section.md](./follow-up-protocol-pointers-by-section.md):
    options that interact. B here writes protocol pointers again, and that
    item asks how items point at protocol rules. If the user answers that item
    first, B uses the form of its answer.
  - [follow-up-copies-of-changed-protocol-sections.md](./follow-up-copies-of-changed-protocol-sections.md):
    the same class. It records Cal's answer of 2026-12-05, in his words
    "should always just use the latest rules on main", which B follows: a
    pointer names the place of a rule, not a copy of it.
  - [follow-up-text-errors-2026-12-09-index-types.md](./follow-up-text-errors-2026-12-09-index-types.md): the same class and the same file. That item also edits `pass-holds-head-usage-until-closing.md`. It also corrects lines 35 to 36 and 254 to 259 here, because the link of that pair already holds both ways. Neither item waits for the other.
- **Recommendation:** B. One pass corrects each listed fact and link with no
  answer needed. C best protects these items, but the class fix of
  `follow-up-checks-miss-claim-conditions.md` would make its long pass
  needless.
- **Action:** fix after merge, apply B, because the items belong to the build
  work on `main`, the fixes change no file of the element inspection work, and
  one branch from `main` fixes them for every branch.
