# First warm-start edit builds every detail

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-19, from branch `calummoore/mokly-publish-path`: a
  problem that the options check of its design calls found outside the
  scope. Updated on 2026-11-21 from the branch
  `calummoore/mokly-edit-comparison-cost-bo07`, which timed the warm edits of
  the `mokly-cloud` catalogue. Updated on 2026-11-22 from the branch
  `calummoore/mokly-edit-background-render-olos`, which shares unchanged
  details, and again on the same day after that branch built and measured
  option H, which did not merge. Updated on 2026-12-02 from the check of
  finding 10 of round 2 of the review of branch
  `calummoore/smaller-json-milestone-7-family-files-jxf1`. That check found
  the copy question open again for family files.
- **Location:** `crates/mokly-server/src/changes.rs:158` (`project`),
  `crates/mokly-server/src/changes_detail.rs:28` (`apply`),
  `crates/mokly-server/src/detail_publication.rs:41`
  (`RecentDetails::publish`), `crates/mokly-server/src/snapshot.rs:255`
  (`encode_index`), `crates/mokly-server/src/changes_execution.rs:169`
  (`ChangesPass::publish`) and line 198 (`install_ready`),
  `crates/mokly-server/src/shared_publication.rs:77` (`SharedPublication::changes`),
  `crates/mokly-model/src/projection.rs:74` (`index`),
  `crates/mokly-compare/src/projection_index.rs:26` (`apply`),
  `crates/mokly-model/src/projection_usage.rs:108-114` (`workspaces`, the
  cause of the rebuilds of the first edit), and
  `crates/mokly-server/src/detail_encoding.rs:25` (the `detail.build` span
  that A counts).
- **Reason:** On 2026-11-21 the user asked for this phase as a separate later
  task, and its next step, option A, is a measurement that no branch has run
  since Serve shares whole families.

- **Source:** Implementation.
- **Category:** Performance.
- **Terms:**
  - **Detail:** one `EntryDetail` record of a catalogue entry, which Serve
    holds behind an `Arc` in `Snapshot::details`.
  - **Classification:** one Changes pass of Serve after a source edit, which
    finds or prepares the base, compares every view, and publishes the result.
  - **Warm edit:** a source edit in a running Serve process after its first
    classification, when Serve keeps a base and view comparisons.
  - **Ready publication:** the last step of a classification, which projects
    the comparison result into a new index and new details and commits them
    as `ready`.
  - **Snapshot:** the published state of one Serve revision, `Snapshot` in
    `crates/mokly-server/src/snapshot.rs`, with the index, the details, and
    their encoded files.
- **Background:**
  - History of this item:
    - On 2026-11-19 its title was "Changes copies every detail to stamp a
      revision". It asked whether the revision stamp of `changes::project`
      copies every detail.
    - On 2026-11-21 a timing run measured the whole ready publication. The
      user asked to handle that phase in a separate later task. This item took
      in the phase, so that one item holds the whole investigation.
    - On 2026-11-21 the title, the root question, option A, the left-out
      line, the previous examples, the recommendation, and the action
      changed. Options B and C keep their text of 2026-11-19 and gain notes.
      Options D to G are new.
    - On 2026-11-22 the serial work cuts of branch
      `calummoore/mokly-edit-background-render-olos` applied options B and E
      and changed the typed revision rule, as the parts below say. This item
      then took in the cost of the first edit after a warm start, and its
      problem, recommendation, and action changed.
    - On 2026-11-22 the second speed change of that branch split the first
      edit (option A) and built option H. That change, H, W1, and C1, was
      built with H in commit `ea6724a03` and reverted in `11f8e4ac4`, and it
      never opened a pull request. Its code stays at
      https://github.com/mokly-ai/mokly/tree/0910565bf3a7abac064b2bc7b04845e913ee1260.
      H did not merge. Option H below
      gives its measurements, and option I, new on that date, gives the cut of
      its memory.
    - W1 and C1 were the two other cuts of that change. W1 kept a copy of the
      adopted watch record with the resources that the background pass
      observed, so that a later candidate with equal inputs reused it. C1
      kept an index of the React Native Web style registry text in each
      sidecar generation. C1 came back on 2026-11-23 for the cold start.
      [serve-edit-background-pass-split.md](./serve-edit-background-pass-split.md)
      gives both in its section "H, W1, and C1, measured on 2026-11-22".
    - On 2026-11-22 the performance orchestrator closed that change, because
      its memory cost was near the 2% limit and its pooled speed check missed
      its bar, as option H says.
    - The commits `ea6724a03`, `11f8e4ac4`, and `0910565bf` are not in a
      fresh clone, and no branch of the remote holds them. Read their code
      through the GitHub link above.
    - The recommendation of this item changed over time. Until 2026-11-21 it
      was A, then B if the measurement showed a cost. Then it was A on every
      warm edit. Until 2026-11-22 it was A on the first edit after a warm
      start, and then H if the split showed that the detail builds were its
      largest part. From 2026-11-22 it was "H with I", and from 2026-12-01 I,
      only if an allocator change removes the retained core RSS of
      [core-rss-retained-free-pages.md](./core-rss-retained-free-pages.md).
      On 2026-12-08 that condition is still open, so the recommendation is A
      for family files.
  - The performance orchestrator was the coordinating agent session of the
    Serve speed work that ended on 2026-11-24. The user delegated the design
    calls of that work to it. So its choices in this item are agent calls,
    not recorded user decisions. The user decisions that this item copies
    are those of 2026-11-16 and 2026-11-21, below and in the **Reason**.
  - Mokly Serve serves a mockup catalogue for development and watches its
    sources. After each source edit, it prepares a new head generation from
    the working tree.
  - A cold start is a Serve start with a fresh cache. A warm start is a
    Serve start that restores its state from the cache and the render store
    that an earlier Serve session of the same catalogue left. To make one for
    A, start Serve, wait for its first `ready` Changes, stop it, and start it
    again with the same cache and the same `--base`. The first edit after a
    warm start is the first source edit of that second session.
  - Then a classification compares the head with the base: the merge base of
    `HEAD` and the configured review base. Serve publishes the result as the
    Changes state of the catalogue index and the details.
  - The `changes.classify` timing span covers one classification. It ends
    when the `ready` or `unavailable` state commits. No standard timing span
    covers the ready publication alone.
  - `ChangesPass::publish` calls `install_ready`, which checks the room of the
    comparison store. Then it runs `SharedPublication::changes` on a blocking
    task.
  - `SharedPublication::changes` takes the build lock and calls
    `changes::project` with the current snapshot. This runs on each Changes
    publication, on the path to the Changes result.
  - `changes::project`, at `crates/mokly-server/src/changes.rs:159-167`,
    calls `project_with`, at `:199-251`, which runs these parts in this
    order:
    - `projection::index` builds the whole index from the catalogue model and
      the view keys.
    - `projection_index::apply` adds the comparison result. The records and
      the detail ids of removed entries follow.
    - Then `project` builds the next snapshot from clones of the parts of the
      current one, at lines 234-244.
    - `changes_detail::apply` computes the inputs of each detail: the source
      detail, the workspace projection of the entry, and its Changes
      evidence. For each family, it compares the inputs of every member with
      the record of the previous Changes publication of the same kind. When
      all are equal, it shares that record and its file, with no copy and no
      build. Otherwise it builds every member of the family. Until 2026-11-22
      it cloned each detail, cleared its comparison fields, computed the usage
      workspaces of all details again, and put each detail in a new `Arc`.
      From 2026-11-22
      until the family file change of 2026-12-01, it shared or built each
      detail alone. The family file change is the change of the branch
      `calummoore/json-optimisation-plan-4bg8` that writes one detail file for
      each family, a parent and its variants.
    - Only a built or changed family takes `Some(next.index.revision)`. Then
      `RecentDetails::publish` reuses the file of an equal earlier family, or
      encodes the family file. Until 2026-11-22 a loop stamped the revision
      on every detail.
    - `encode_index` encodes the index. Since 2026-11-22 the canonical
      encoder sorts the keys of each object while it writes, with no second
      value tree.
  - After `project`, the publication installs the comparison metadata files.
    Then it swaps the snapshot and sends one event.
  - The unit of reuse before the family file change, on 2026-12-01. The
    lines in this list are those of the branch
    `calummoore/json-optimisation-plan-4bg8` just before that change, after
    its merge of `main` with #630 and #643. The head no longer holds these
    lines, so each pointer is a GitHub permalink at that merge:
    - Serve built, encoded and reused one detail for each entry. It kept the
      details by entry path in `Snapshot::details` at
      [`crates/mokly-server/src/snapshot.rs:40`](https://github.com/mokly-ai/mokly/blob/585caa977b88d9f2ccc4bb2c0c6266935347491b/crates/mokly-server/src/snapshot.rs#L40),
      kept four slots for each path in `RecentDetails` at
      [`crates/mokly-server/src/detail_publication.rs:15-17`](https://github.com/mokly-ai/mokly/blob/585caa977b88d9f2ccc4bb2c0c6266935347491b/crates/mokly-server/src/detail_publication.rs#L15-L17),
      and wrote each detail as `entries/{path}.json` at
      [`crates/mokly-server/src/changes_detail.rs:45`](https://github.com/mokly-ai/mokly/blob/585caa977b88d9f2ccc4bb2c0c6266935347491b/crates/mokly-server/src/changes_detail.rs#L45).
    - At that point, the change that raises the catalogue index to version
      10 and the entry detail to version 5, on the branch
      `calummoore/json-optimisation-plan-4bg8`, set `ENTRY_DETAIL` to 5 in
      `crates/mokly-model/src/versions.rs`, and no code built a family file.
    - `docs/protocol/mokly-shell-delivery.md` already required one family
      file for a parent and its variants, in its section Routes. Its section
      Updates In Serve required that a family whose content does not change
      keeps its file. The status line of that page said that the family
      files and their reuse in Serve were not built yet. The status line of
      `docs/protocol/mokly-format-versions.md` named the family and historical
      files, and the source of the after pane of a comparison, as not built
      yet. It did not name the reuse in Serve.
  - The unit of reuse since the family file change of 2026-12-01, on the
    branch `calummoore/json-optimisation-plan-4bg8`:
    - Serve builds, encodes and reuses one family file for each family.
      `RecentDetails` keeps four records for each family, by the path of its
      parent, at `crates/mokly-server/src/detail_publication.rs:18-20`. Each
      family file is `entries/{parent path}.json`, at
      `crates/mokly-server/src/detail_family.rs:30-32`.
    - The status lines of `docs/protocol/mokly-shell-delivery.md` and
      `docs/protocol/mokly-format-versions.md` no longer name the family
      files.
  - The `mokly-cloud` catalogue of the measurements below now lives in this
    repository: the root `mokly.config.json`, with its entries under
    `docs/mockups/src/entries`.
  - The copy question of 2026-11-19 and the code since then:
    - On 2026-11-19 this item said that the clone shares each detail `Arc`
      with the current snapshot, so `make_mut` copies every detail.
    - On 2026-11-21 the code ran `changes_detail::apply` before the stamp
      loop, and that function gave each detail a new `Arc`. By reading only,
      the stamp should have found one owner and copied nothing.
    - So on 2026-11-21 the copy premise of 2026-11-19 was unproved. The clone
      of each detail happened in `changes_detail::apply` instead. Nobody had
      timed the stamp alone.
    - From 2026-11-22 an unchanged detail was shared, and the stamp loop was
      gone, so the question closed.
    - Since the family file change, Serve shares, stamps and encodes whole
      families, so the unchanged members of a changed family are copied
      again. By a read of the code on 2026-12-10, at the head of the smaller
      catalogue JSON branch:
      - The Changes publication shares the record of a family only when the
        inputs of every member equal the record. Otherwise `rebuilt` clones
        every member, also the unchanged ones, at
        `crates/mokly-server/src/changes_detail.rs:55-76` and `:197-217`.
        `RecentDetails::publish` then copies nothing more, because each
        rebuilt member has one owner and already holds the new revision.
      - Usage completion and the rebuild copy the unchanged members of each
        family that they encode. Usage completion is `evidence::project` at
        `crates/mokly-server/src/evidence.rs:102`. `stamp` at
        `crates/mokly-server/src/detail_publication.rs:120-130` and the
        `detailId` writes at `crates/mokly-server/src/detail_encoding.rs:35-39`
        call `Arc::make_mut` on members that the previous snapshot or the
        rebuild sources still own.
      - [serve-copies-unchanged-family-members.md](./serve-copies-unchanged-family-members.md)
        holds this work.
  - The `README.md` of `mokly-server` says that each response inserts the
    current revision into the stored bytes. A decision of 2026-11-22 of the
    performance orchestrator changed its second rule: a shared detail keeps
    the typed `revision` of the publication that built it, because every
    served response takes the current revision from `RevisionFile`. Until
    then, reuse never changed the typed `revision` that a phase stamps on its
    details.
  - The first edit after a warm start, measured by the performance
    orchestrator on 2026-11-22 in 12 Serve sessions on mokly-cloud, on `main`
    and with the cuts of that date: the first edit of each session had 366
    `detail.build` spans between the end of `graph.prepare` and the start of
    `index.build`, with a mean of 125 ms, in a range of 92 to 205 ms. Edits 2
    and 3 had no `detail.build` there and took 15 to 16 ms. The startup
    restores its state from the store, so the core probably holds no encoded
    details of the startup generation to share. Candidate fixes: encode or
    keep the details of the startup generation at idle after the first ready
    Changes, or reuse the stored bytes of the unchanged details. At that date
    each Serve `detail.build` span wrapped the encode of one entry detail.
    Since the family file change it wraps the encode of one family file, at
    `crates/mokly-server/src/detail_encoding.rs:25`.
  - By a read of the code on 2026-12-02, after the merge of #649, the family
    file change, into the smaller catalogue JSON branch, the cause still holds for family
    files. While an edited entry has pending usage,
    `projection_usage::workspaces` gives no workspace, at
    `crates/mokly-model/src/projection_usage.rs:108-114`. So the first
    rebuild leaves the `workspace` of each member unset, and no kept family
    record equals its members. `RecentDetails::publish` then encodes the
    family again.
  - The gate of the performance orchestrator on 2026-11-22 measured
    `changes.classify` per warm mokly-cloud edit at 181 ms on `main` and
    140 ms with the cuts of that date, which also include two cuts outside
    this phase.
  - The problem over time:
    - Later warm edits share their unchanged details since 2026-11-22.
    - Until 2026-11-22 the problem was: each warm edit spends a mean of
      55.6 ms in the ready publication, almost all of it in
      `changes::project`, which built the whole index and every detail again.
    - The figures of this item come from 2026-11-21 and 2026-11-22, when
      Serve built, encoded and reused one detail for each entry. Since the
      family file change it does so for each family.
    - Nobody has measured since then the number of family encodes of the
      first edit after a warm start, their time, the parts of
      `changes::project`, or the memory that H and I keep for each family.
  - Requirements that stay:
    - Each publication replaces the index and the details in one step and
      raises `revision` by one. Source:
      [Updates In Serve](../../docs/protocol/mokly-shell-delivery.md#updates-in-serve).
    - The index lists the `detailId` of each detail file. A family whose
      content does not change keeps the `detailId` and the bytes of its file,
      apart from `revision`. Source: the same section. Since the family file
      change of 2026-12-01, Serve applies the rule to each family file.
      In release `v0.23.0`, and until that change, it applied the rule to the
      detail of each entry.
    - The event stream writes one message for each publication. A failed
      candidate leaves the last published state in place. Source: the same
      section.
    - Serve publishes a terminal status only for the latest generation. It
      discards a result from a superseded generation. Source:
      [Changes in Serve](../../docs/protocol/mokly-changes.md#changes-in-serve).
    - A classification that reuses comparisons publishes the same bytes,
      counts, warnings, and diagnostics as a full comparison. Source:
      [View Comparison Reuse](../../docs/protocol/mokly-comparison-reuse.md).
    - Each step that combines views or entries runs again over every view in
      each classification, with the current usage of both sides. Source:
      [Proven view reuse](../../docs/protocol/mokly-changes-serving.md#proven-view-reuse).
    - These steps include the review result with its projection onto the
      index and the details. Decision in force: Serve reuses single view
      comparisons only, not the final result of an entry or the catalogue.
    - On 2026-11-16 the user asked to keep improving the speed and the
      reliability of Changes. The same decision forbids any change that can
      exhaust a machine's memory.
  - Measurement setup, an investigation on 2026-11-21, not an acceptance
    result:
    - Mokly at `beb87a53a6c0cd4fb72b03fba404ca1318894ad8`, before PR #459,
      which merged as `793d0c77d`. PR #459 changed sidecar PostCSS
      preparation and render code, not the code of this phase.
    - The `mokly-ai/mokly-cloud` catalogue at
      `194fdb789b243ca649a592c6488e8d56b0a32be5`. It has 381 expanded
      records: 283 screens, 94 components, and 4 use cases. It has 1,508
      document views. The 167 entries of 2026-11-19 count authored entries.
    - Linux with four vCPUs, four sidecars, four comparison workers, and
      Node 24.22.1. The core was a release build. The npm packages were built
      from the same source.
    - A strict build of the catalogue with Changes and `--base HEAD` passed.
      It wrote 5,485 files.
    - Each sample started
      `mokly serve --config mokly.config.json --base HEAD --sidecars 4 --port 4289 --debug-timings`
      from the restored source. Then it made two one-line title edits in
      `docs/mockups/src/screens/product/settings/slug-editor.tsx`, at line 35
      of that file at `mokly-cloud` commit `194fdb789`. On 2026-12-10, at the
      head of the smaller catalogue JSON branch, the title lines of the same
      file are lines 27 and 36.
    - The harness waited for each `ready` publication through the Serve
      events. It added no timeout, retry, or sleep.
    - In each warm edit, all 1,508 views took part: 1,464 reused and 44
      compared. Each edit published `ready` and served all 381 current
      details.
    - A temporary Rust probe outside the repository timed the parts. Mode
      `off` disables its hooks. Mode `coarse` times phases. Mode `detail`
      also times single calls.
    - The modes ran in interleaved rounds, with ten warm edits for each mode.
  - Results, as coarse means over ten warm edits, in milliseconds. A parent
    includes its children:
    - Classification: 384.040. The comparison: 271.878. Outside the
      comparison: 112.162.
    - The ready publication, from the call of `ChangesPass::publish` to its
      return: 55.623. The means of the five runs range from 42.0 to 64.4.
    - Inside it, `changes::project`: 54.443.
    - Inside `project`, the detail loop with the stamp took 11.115, and the
      index encoding took 10.162. About 33 ms of `project` lies outside these
      two parts.
    - In mode `detail`, `changes_detail::apply` took a mean of 17.535 over ten
      warm edits, with a range of 12.2 to 43.2. That is another mode, so do
      not subtract it from coarse values.
    - Other parts outside the comparison: the kept-base freshness check
      37.202, the pin of the selected base 6.207, and the final Git reference
      check 3.756.
  - Limits of the measurement:
    - In mode `off`, the comparison mean was 211.10 ms, with a range of 157 to
      333 ms. The coarse mean was 272.20 ms. Do not read a difference between
      modes as probe overhead or as a saving.
    - The coarse comparison mean is 271.878 ms under "Results" and 272.20 ms
      here. The records of 2026-11-21 give both values and do not explain the
      difference. Read both as about 272 ms.
    - In mode `off`, a classification spent a mean of 96.1 ms outside the
      comparison. Mode `off` gives no split of that time.
    - Use coarse and off values to rank work. Use detail values only to name
      parts. Never add values of different modes, or a parent and its child.
    - Mode `off` is the probe binary with its hooks off, not a clean core.
    - The classification value is the probe's own interval. The standard
      `changes.classify` span also includes the probe's event output.
    - One machine, one catalogue, and one edit shape. No change was tried, so
      no saving was measured.
- **Problem:** The first edit after a warm start builds and encodes most
  detail files again, because Serve keeps no record in the shape of that
  rebuild. On 2026-11-22, before the family files, that work had 366
  `detail.build` spans of one entry detail each on mokly-cloud, with a mean
  of 125 ms. Since the family file change of 2026-12-01 Serve encodes one
  file for each family,
  and nobody has measured this edit for family files.
- **Impact if no action:** The first edit after each warm start keeps more
  work on the path to published Changes than the later edits: about 125 ms on
  mokly-cloud on 2026-11-22, with one detail for each entry. The cost for
  family files is not measured.
- **Root question:** How can Serve publish the ready Changes state sooner
  after a warm edit, with the same index, details, bytes, revision, and event?
  Until 2026-11-21 the root question was: how does a Changes publication give
  each detail its revision without a copy of every detail?
- **Options:**
  - **A.** Split first, with no product change. On current `main`, time each
    part of `changes::project`, the metadata installation, and the commit.
    Time the stamp alone, and check whether it copies a detail. Count the
    details that `RecentDetails::publish` reuses and encodes, and give the
    size of the encoded index. Run the `mokly-cloud` catalogue, now the root
    `mokly.config.json` of this repository, `examples/basic`, and the default
    React variant of the
    [large fixture](../../tests/fixtures/large/README.md). Keep the probe and
    its results out of the repository, and add no test. Then record the split
    here, and recommend the option for the largest part. On 2026-11-19, A
    timed only the stamp loop, at effort Small. Since 2026-11-22, A splits
    the first edit after a warm start with one clock, before any code, as the
    performance orchestrator asked: the 366 `detail.build` spans and the work
    around them. Since the family file change, A counts the family files that the
    first edit encodes and times their encodes, because each `detail.build`
    span now wraps one family. Effort: Medium.
  - **B.** Copy and stamp only the details that change in this publication,
    and keep the shared `Arc` of the others, if the reuse rule allows it. It
    acts after the complete projection, so it keeps the projection rule. It
    helps only if A shows that the stamp copies details. Effort: Medium.
    Applied on 2026-11-22 for one detail for each entry: an unchanged detail
    was shared with its typed revision, and only a built or changed detail
    took the new revision. Since the family file change the share unit is the
    family. When one member's inputs differ, `rebuilt` clones and stamps every
    member, the unchanged ones too, at
    `crates/mokly-server/src/changes_detail.rs:62-71` and `:194-195`.
    [serve-copies-unchanged-family-members.md](./serve-copies-unchanged-family-members.md)
    holds that copy.
  - **C.** Stamp the revision only at the encoding, and keep the typed
    details free of it, if every typed consumer can take the revision from
    the snapshot. It also acts after the complete projection. It helps only
    if A shows that the stamp costs time. Effort: Large.
  - **D.** Keep the projected parts of the last publication, and project again
    only the parts whose exact inputs changed. Cost: it skips part of the
    projection onto the index and the details, which each classification
    must run over every view. So it needs a user decision and a change of
    `docs/protocol/mokly-changes-serving.md` first. Each kept part also needs
    a complete input proof and an existing bound. A missed input publishes a
    stale detail. Effort: Large.
  - **E.** Make the complete projection cheaper, with the same output bytes.
    For example, remove the clone of each detail in `changes_detail::apply`,
    and encode the index with fewer copies. Each classification still
    projects every view. Cost: it helps only the parts that a split names.
    Effort: Medium. Applied on 2026-11-22: no clone of an unchanged detail,
    and an index encoder with no second value tree. Since the family file
    change the unchanged members of a changed family are cloned again, as B says.
  - **F.** Start the projection parts that do not read the comparison result
    while the comparison runs, such as `projection::index`. Apply the
    comparison result after it ends. Each classification still runs every
    projection step. Cost: the snapshot can change in that time. The work
    must then start again from the current snapshot, as
    `SharedPublication::changes` already does after a replaced snapshot. It
    removes no work. Effort: Medium.
  - **G.** Add permanent timing spans for the parts of `changes::project`, and
    allow them in `crates/mokly-cli/src/serve_trace_stages.rs`. Every
    `--debug-timings` run then shows the split. Cost: more timing records for
    each classification. Stage names are diagnostic details under
    `docs/protocol/mokly-timings.md`. Effort: Small.
  - **H.** Give the first edit after a warm start details to share: encode or
    keep the details of the startup generation at idle after the first ready
    Changes, or reuse the stored bytes of the unchanged details. Each needs
    the same published bytes and a whole-tree memory peak within 2% of
    `main`. Cost: idle work or memory after each start. Effort: Medium.
    Built and measured on 2026-11-22, and reverted:
    - The code: commit `ea6724a03`, which `11f8e4ac4` reverts. A return of H
      starts from it and from two review results of 2026-11-22 on it. The
      idle step called `install_records` on a Serve async thread
      (`crates/mokly-server/src/idle_records.rs:107-117` at `0910565bf`),
      where every other caller of the build lock uses
      `tokio::task::spawn_blocking`. The step stopped on
      `PublicationWriter::candidate`, which the rebuild loop calls after the
      debounce. It did not stop on the writer activity lease, which the plan
      of that work named: a `WriteLease` of `WriteActivity` in
      `crates/mokly-graph/src/write_activity.rs`, which local Serve work holds
      to pause optional writes.
    - At the head, `idle_records.rs` and `install_records` do not exist, and
      the `PublicationWriter` trait at
      `crates/mokly-server/src/publication.rs:136-139` has only `replace`.
    - The build: after the first ready Changes, an idle step built the detail
      that the next rebuild builds for each unchanged entry, with the code of
      the rebuild, encoded it in chunks of 32 on idle workers, and kept it as
      a ready rebuild record. Each path kept two rebuild records, one for each
      usage shape, so five records in all. The plan of that work is kept at
      https://github.com/mokly-ai/mokly/blob/0910565bf3a7abac064b2bc7b04845e913ee1260/plans/serve-first-edit-and-style-cuts.md?plain=1.
    - The split of option A on mokly-cloud: the 366 encodes of the first edit
      took 37 to 46 ms. A rebuilt detail of an unchanged entry differs from
      its usage record only in `workspace`, which the rebuild leaves unset
      while an edited entry has pending usage. So no kept record had the
      shape of that rebuild.
    - Speed: the timed gate of the performance orchestrator, 4 rounds, gave
      the window from the end of `graph.prepare` to the start of
      `index.build` on the first edit as 100 ms with 366 `detail.build` spans
      on `main` and 67 ms with none. In a Serve session of the branch, every
      rebuild encoded no detail, against 375, 0, 13, 305, and 0 on `main`.
      The idle step made 377 encodes, 94 to 109 ms of wall time and 45 to
      54 ms of encode time, starting 8 to 9 ms after the first ready Changes.
    - The speed bar that H missed: the decisive check, untimed, needed all
      edits at least 15 ms sooner than `main`, and edit 1 not slower. Pooled
      over 12 warm rounds of 3 one-line edits, all edits were 12 ms sooner,
      which missed that bar. Edit 1 was 4 ms sooner. A return of H or I must
      pass the same bar.
    - Bytes: the strict build and Serve byte proofs of the branch were equal
      to `main`.
    - Memory on mokly-cloud, one cold session of 10 edits for each arm with a
      counting allocator in the core. The counting allocator was a temporary
      wrapper of the mimalloc global allocator of the core, at
      `crates/mokly-cli/src/main.rs:111-112`, that reports the live bytes. It is
      not in the repository: the ready records held 8.9 MiB of
      typed details and 9.6 MiB of encoded bytes, 18.5 MiB, from the first
      ready Changes until the first edit. At the first edit the rebuild
      shared the encoded bytes, its own typed details replaced the typed
      copies, and the extra records then held about 1.4 MiB: the pending
      slot, 377 small records of 0.8 MiB, and small differences. The peak
      live heap was 542 MiB against 538 MiB. But the core RSS settled about
      37 MiB higher after the idle step and stayed higher for all 10 edits: a
      median of 995 MiB against 949 MiB. The item
      [core-rss-retained-free-pages.md](./core-rss-retained-free-pages.md)
      holds that retention.
    - Memory on `examples/basic`: 241 records, 8.6 MiB typed and 11.8 MiB
      encoded, until the first rebuild; the live heap peak rose at the first
      edit, 512 MiB against 486 MiB.
    - The pooled whole-tree memory checks passed: mokly-cloud +1.27% and
      `examples/basic` +1.97% over 8 cold pairs each, with W1 and C1 of the
      same change. A pair is one untimed cold 10-edit Serve session of each
      arm. The whole-tree peak is the highest sample of the anonymous memory
      and swap of one session, read from its cgroup. The check passes when the
      paired mean of the peak differences is at most 2% of the peak of `main`.
  - **I.** H, with no typed copy in a ready record. Since the family file
    change the unit of reuse is the family, so H and I keep one ready record and one
    check for each family, not for each entry path. Effort: Medium.
    - The idle step builds the members of each family with the code of the
      rebuild, as H did for each entry. It checks that each member equals the
      same member of the usage record of the family with the workspace unset,
      through `equivalent_with` at
      `crates/mokly-server/src/detail_publication.rs:144`.
    - If every member passes, the slot keeps only the encoded family file, a
      reference to that usage record, a marker for the unset workspace, and
      the `detailId` of the file. The encoder sets one `detailId` for the
      whole family, the digest of its canonical preimage, and writes it into
      each member, at `crates/mokly-server/src/detail_encoding.rs:35-39`. A
      share gives the new members the id of the record that they share, so
      the slot must keep the id of its file.
    - The rebuild compares each of its members with the reference and the
      marker, so it needs no copy. If a check fails, the slot keeps the typed
      family, as H did. The bytes stay equal, because the kept file encodes
      exactly the members that the rebuild compares.
    - Saving, measured on 2026-11-22 with one record for each entry: 8.9 MiB
      of live data on mokly-cloud and 8.6 MiB on `examples/basic` until the
      first edit. Nobody has measured it for family files. If the item
      [core-rss-retained-free-pages.md](./core-rss-retained-free-pages.md)
      shows that the typed copies that the first rebuild frees cause the
      retained RSS, I also removes that part.
    - Cost: `RecentDetails` keeps four slots for each family, by the path of
      its parent, at `crates/mokly-server/src/detail_publication.rs:18-20`.
      It has `retain_paths`, `publish` and `matching`. On 2026-12-09
      `matching`, which compares a family with one slot member by member,
      replaced `record`, which returned the slot. The change of 2026-12-01
      that writes one detail file for each family removed `keep`, which
      `origin/main` still has. I adds a fifth slot for the
      ready rebuild record, a lookup like the `find` and `holds` of H, which
      `11f8e4ac4` removed, a new record form and its use in `publish`, and
      tests for a share, a failed check, and the id.
- **Left out:**
  - Change nothing. It fails the goal of a shorter warm edit.
  - Publish `ready` before the projection ends, or publish the index and the
    details in two steps. Each publication replaces both in one step.
  - Keep the old bytes of a changed detail, or keep the old revision. That
    breaks the publication rules above.
  - The version of 2026-11-19 left nothing out.
- **Assumptions:**
  - The publication rules above stay. Source: the sections Updates In Serve
    and Changes in Serve. Every option keeps them.
  - The published bytes equal a complete projection of the same state.
    Source: the reuse rule of comparison serving. Every option keeps it.
  - Each classification projects the review result onto the index and the
    details over every view. Source: Proven view reuse. Every option except
    D keeps it, and D needs a user decision first.
  - No option adds a store, a bound, an error, or a gate. Source: the user
    decision of 2026-11-16. D must keep its parts within an existing bound.
  - One catalogue shows the cost. Source: the measurement of 2026-11-21. A
    adds `examples/basic` and the large React fixture.
- **Wider fix:** None, because this is a speed opportunity, not a class of
  defect. G keeps the parts of the phase visible in later timing runs.
- **Previous examples:** `head-graph-preparation-cost.md` asks for a split of
  another warm-edit phase before it chooses a fix. The version of 2026-11-19
  found none.
- **Related:**
  - [kept-base-freshness-edit-cost.md](./kept-base-freshness-edit-cost.md):
    the same measurement. It records the kept-base freshness check, the other
    deferred phase outside the comparison.
  - [serve-edit-background-pass-split.md](./serve-edit-background-pass-split.md):
    the second speed change that built H also built W1 and C1. That item
    holds the measurements of all three of 2026-11-22 and the decision to
    close them. Until 2026-11-22 this line said that the next speed pull
    request ranks the fix of the first edit after a warm start with the safe
    CPU cuts of the pass.
  - [core-rss-retained-free-pages.md](./core-rss-retained-free-pages.md): the
    retained core RSS that decides whether I can come back.
  - [canonical-json-builds-a-value-tree.md](./canonical-json-builds-a-value-tree.md):
    the same encoder. Option E here removed the second value tree of the
    canonical encoder on 2026-11-22. Its option C removes the first, the
    `serde_json::Value` that `canonical::to_string` builds for each encode of
    the index (`encode_index`, `crates/mokly-server/src/snapshot.rs:255`) and
    that `canonical::detail_preimage` builds for each detail encode
    (`crates/mokly-model/src/detail_encoding.rs:129`, which Serve reaches
    through `detail_encoding::family` at
    `crates/mokly-server/src/detail_encoding.rs:32`). So it changes the
    detail encodes, which took 37 to 46 ms of the first edit in the split of
    2026-11-22.
  - [follow-up-text-errors-2026-11-22.md](./follow-up-text-errors-2026-11-22.md):
    the same term. It corrects the definition of a warm edit in this item.
  - [mimalloc-v3-7-upgrade.md](./mimalloc-v3-7-upgrade.md): a weak link, the
    allocator. Its upgrade is one possible allocator change for the condition
    that the recommendation here waits for: the end of the retained core RSS.
  - [serve-copies-unchanged-family-members.md](./serve-copies-unchanged-family-members.md):
    the same code and the copy question of this item. Since the family files,
    a publication that changes one member of a family copies its unchanged
    members, and that item holds the fix. Its option C changes
    `RecentDetails::publish`, and option I here adds a record form to the
    same function. The later change adapts to the earlier one. The copy of
    unchanged members at `crates/mokly-server/src/detail_encoding.rs:35-39`
    and the stamp in `crates/mokly-server/src/detail_publication.rs` share
    one cause: a per-member `EntryDetail` that repeats family data. The Rust
    readers no longer have that cause: they return one `DetailFileRead` for
    each file, at `crates/mokly-model/src/detail_read.rs`, which Serve does
    not use. Option D of that item would carry one family value into the
    Serve snapshot. If that value lands first, the ready record of I keeps
    that family value, not a list of member details.
  - [serve-size-warning-for-reused-families.md](./serve-size-warning-for-reused-families.md):
    the same code, the reuse branch of `RecentDetails::publish` at
    `crates/mokly-server/src/detail_publication.rs:64-73` and the family
    share at `crates/mokly-server/src/changes_detail.rs:50-61`. H and I give
    the first edit after a warm start records to reuse, so each family that
    they reuse also skips the encoder that gives the `detail-size` warning.
    Under option C of that item, Serve reports the warning from the installed
    files, so I then needs no change for it.
  - [revision-slot-found-by-search.md](./revision-slot-found-by-search.md):
    the same code. Its option D changes the index encode at
    `crates/mokly-server/src/changes.rs:206-209`, inside `changes::project`.
    The index encoding is one of the two measured parts of `project` here,
    10.162 ms on 2026-11-21, and option E here aims at it. The change that
    lands second adapts.
  - [input-changes-from-view-comparison.md](./input-changes-from-view-comparison.md):
    its option B removes the base usage reads of the workspace projection,
    which Serve's Changes publications also run. Neither item waits for the
    other.
  - [removed-component-unproven-empty-lists.md](./removed-component-unproven-empty-lists.md):
    the same code and the same cause. Its **Location** names the readiness
    check of `projection_usage::workspaces` at
    `crates/mokly-model/src/projection_usage.rs:103-114`, which leaves the
    workspace of the first rebuild unset here, and the Serve caller at
    `crates/mokly-server/src/changes_detail.rs:101-110`. Its option B
    changes when a file gets a workspace, so it changes which family records
    equal their members here. The change that lands second adapts. Neither
    item waits for the other.
  - [render-store-idle-work-owners.md](./render-store-idle-work-owners.md):
    the same rule. It defines the idle rule of Serve and the writer activity
    lease of each Serve job. Options H and I here add an idle job, which must
    follow that rule and hold that lease. Neither item waits for the other.
  - [head-graph-preparation-cost.md](./head-graph-preparation-cost.md): the
    same code. Its option C and option G here both add sub-stages to the
    allow list in `crates/mokly-cli/src/serve_trace_stages.rs`. One change
    can carry both. Neither item waits for the other.
  - [pass-holds-head-usage-until-closing.md](./pass-holds-head-usage-until-closing.md):
    a part of the same cost. Its option D makes `DetailView.usage` an
    `Arc<CatalogueUsage>`, so each detail copy that this item counts no longer
    deep-copies usage. Neither item waits for the other.
  - [failed-stage-spans-report-ok.md](./failed-stage-spans-report-ok.md): the
    same span. Its options change how the Serve `detail.build` span at
    `crates/mokly-server/src/detail_encoding.rs:25` reports its status, and A
    here counts that span. The counts of A do not depend on the status.
  - [serve-scoped-tracing-context.md](./serve-scoped-tracing-context.md): a
    weak link, the same function. Its options wrap the thread hop inside
    `install_ready`, at `crates/mokly-server/src/changes_execution.rs:207-209`.
    Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    it records text problems of this item that a later branch fixes. Neither
    item waits for the other.
- **Recommendation:** A. The figures of this item count one detail for each
  entry, and I waits for an allocator change that
  [core-rss-retained-free-pages.md](./core-rss-retained-free-pages.md) has not
  found, so a split of the first edit for family files must choose the next
  option. I best cuts the first edit, if that allocator change comes.
- **Action:** fix after merge, apply A, because the performance orchestrator
  chose on 2026-11-22 that H comes back only after an allocator change removes
  its retained RSS, and on 2026-12-08 that change has not come.
