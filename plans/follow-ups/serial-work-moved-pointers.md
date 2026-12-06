# Serial-work change moved follow-up line pointers

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from the review of the branch
  `calummoore/conductive-serial-work-in-base-prepare-m8mn` and its finding
  checks. This record started in
  `plans/follow-ups/folder-evidence-line-pointers.md` and moved here, because
  that item would have passed 300 lines. Re-derived on 2026-12-06, after the
  performance orchestrator, for Cal, narrowed the change to the base class
  maps. The narrowed change no longer edits `crates/mokly-sidecar`,
  `crates/mokly-compare`, `crates/mokly-cli/src/render_counts.rs`, or
  `crates/mokly-cli/README.md`. So this item no longer records pointers into
  those files.
- **Location:** These items under `plans/follow-ups/`, at the lines that
  **Background** names:
  - `rejected-link-refresh-drops-bundle-reuse.md:11`, `:14`, and `:16`.
  - `bundle-reply-resends-preparation.md:31`.
  - `evidence-metadata-fifo-open.md:64`.
  - `prepare-only-describe.md:12`.
  - `serve-keeps-stale-dependency-usage.md:19`.
  - `postcss-source-handoff.md:14` and `:73`.
  - `in-process-resolution-coherence.md:13` and `:53`.
  - `jsconfig-resolution-input.md:55`.
  - `runtime-only-workspace-loads.md:6`.
  - `serve-editor-files-disk-cache.md:15` and `:69`.
  - `vite-setup-read-time-evidence.md:52`.
  - `vite-renderer-pruning-css-modules.md:9` and `:155`.
- **Reason:** The serial-work branch records these pointers in place of
  fixing them, because they are in items that the branch does not edit, and
  a fixing branch re-resolves every pointer at its own head.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Line pointer:** a `path:line` reference in a follow-up item under
    `plans/follow-ups/`, or a later "line N" or "lines N to M" for the same
    file. It names a place in a file of the repository.
  - **Serial-work change:** the change on the branch above, as narrowed on
    2026-12-06. It chooses one `ClassMapPath` for each bundle attempt in
    `describe` of `crates/mokly-render/src/bundle.rs`, prepares the class
    maps of a base attempt in `crates/mokly-render/src/bundle_class_maps.rs`,
    and removes the live-head condition of the cold class-map batch in
    `crates/mokly-render/src/stylesheet_class_maps.rs`.
- **Background:**
  - Follow-up items name code places as line pointers. The follow-up layout
    asks for "Each file path and line" in the **Location** field.
  - This record applies the hunks of `git diff -U0 ddb4bd310 HEAD` to each
    line pointer under `plans/follow-ups/`. `ddb4bd310` is `main` after #734,
    and the branch head merges it. A pointer inside a changed hunk gets its
    target from its symbol. Each new line below is the line at the branch
    head.
  - The change moves cited lines in four files:
    - `crates/mokly-render/src/bundle.rs`: a line of `main` moves down by 1
      from line 19, by 6 from line 93, by 7 from line 104, and by 8 from
      line 145. The new lines are an import, the five lines of the
      `ClassMapPath` choice in `describe`, and one argument in each
      `bundle_styles::prepare` call.
    - `crates/mokly-render/src/bundle_styles.rs`: a line of `main` moves up
      by 1 from line 5 to line 14, keeps its number from line 15 to line 136,
      moves down by 1 from line 137 to line 176, and moves up by 3 from
      line 182. Lines 177 to 181, the class-map call of `prepare`, become
      line 178.
    - `crates/mokly-render/src/stylesheet_class_maps.rs`: line 36, the
      live-head condition of the cold batch, is removed, so each later line
      moves up by 1.
    - `crates/mokly-render/README.md`: a line of `main` moves down by 13 from
      line 186, by 15 from line 497, by 21 from line 518, and by 26 from
      line 618. The change rewrites lines 171 to 185, the class-map
      paragraph, and lines 495 to 496, 515 to 517, and 615 of three file
      entries. It adds a file entry after line 617.
  - In each item that the branch edits, it fixed each pointer that it moved,
    so this record names none of them. Where the change made the text of an
    item wrong, it fixed that text in place, as in
    `graph-preparation-compiles-roots-twice.md`,
    `closure-read-items-stale-facts.md`,
    `follow-up-text-errors-2026-12-03.md`,
    `closure-root-compiles-twice-in-batch.md`, and
    `css-root-route-diagnostic.md`.
  - Pointers that were right on `main`. The change moved their lines. Each
    arrow leads from the pointer to its target at the branch head:
    - `bundle-reply-resends-preparation.md:31`: lines 199 to 214 of
      `bundle.rs`, the `cssModules` request of `describe` → lines 207 to 222.
    - `evidence-metadata-fifo-open.md:64`: `bundle.rs:62` to line 75, where
      `describe` chooses a retained compilation → lines 63 to 76.
    - `prepare-only-describe.md:12`: `bundle.rs:240`, `describe_generation`
      → line 248.
    - `rejected-link-refresh-drops-bundle-reuse.md:11`: lines 106 to 125 of
      `bundle.rs`, the link refresh of `describe` → lines 113 to 132. Its
      line 14: lines 199 to 236, the full `bundle` path → lines 207 to 244.
      Its line 16: `bundle.rs:32` to line 49, `BundleState` → lines 33 to 50.
    - `serve-keeps-stale-dependency-usage.md:19`: `bundle.rs:281`,
      `record_usage` → line 289.
    - `postcss-source-handoff.md:14` and `:73`: `README.md:632`, where the
      entry of `src/stylesheet_compiler.rs` names `PostCss::for_root` →
      line 658.
  - Pointers that were already wrong on `main`. The change moved the code
    that they name:
    - `in-process-resolution-coherence.md:13` and `:53` cite `bundle.rs:66`,
      `jsconfig-resolution-input.md:55` cites `bundle.rs:63`, and
      `runtime-only-workspace-loads.md:6` cites `bundle.rs:49`, for the check
      of the reuse evidence in `describe`. The `physical_inputs::current`
      call of that check was at line 78 on `main` and is at line 79 now.
    - `serve-editor-files-disk-cache.md:15` and `:69` cite `bundle.rs:65`,
      and `vite-setup-read-time-evidence.md:52` cites `bundle.rs:69`, for the
      stamp check that lets `describe` reuse a retained state. The
      `state.stamp.matches` call of that check was at line 74 on `main` and
      is at line 75 now.
    - `vite-renderer-pruning-css-modules.md:9` and `:155` cite
      `bundle_styles.rs:128`, and lines 128 to 148, for the class-map
      fallback, `fill_uncovered`. `closure-read-items-stale-facts.md:124`
      records both. `fill_uncovered` was at lines 199 to 232 on `main` and is
      at lines 196 to 229 now.
  - This record leaves out a pointer that was already wrong on `main` when
    the code that it names is not in a file that the change edits. Examples
    are `jsconfig-resolution-input.md:70` and
    `stylesheet-roots-span-parent.md:9`, which
    `folder-evidence-line-pointers.md` records. One wrong pointer is true
    after the change: `storybook-preset-outside-roots.md:94` cites
    `bundle.rs:75` for the `state.stamp.matches` call, which moved there from
    line 74.
  - Two methods find all of them at the head of the fixing branch:
    - Re-resolve each line pointer under `plans/follow-ups/` by its symbol.
    - Or apply the hunks of `git diff -U0` between the commit that wrote a
      pointer and the head to that pointer. A pointer inside a changed hunk
      needs its symbol.
- **Problem:** 18 line pointers in 12 follow-up items cite wrong lines after
  the serial-work change. For 9 of them, the change moved a line that was
  right on `main`. The other 9 were already wrong on `main`, and the change
  moved the code that they name.
- **Impact if no action:** A reader who follows such a pointer opens the
  wrong code and must search for the target. A wrong pointer can also
  mislead a fix.
- **Root question:** How do the items whose pointers the serial-work change
  moved get true source pointers again?
- **Options:**
  - **A.** Leave the pointers. The prose stays correct, and the cited files
    resolve, but a reader opens the wrong lines. Effort: Small.
  - **B.** In a later branch, re-anchor the 18 recorded pointers at that
    branch's commit, with one of the two methods above. Changed on
    2026-12-06: the record now lists every pointer that the change moves, so
    no unlisted pointer remains. Cost: the next move can break them again.
    Effort: Medium.
  - **C.** Apply B, and name the symbol beside each pointer, as #410 did. A
    reader then finds a moved target by its name, and a search for the name
    finds the pointer. Cost: the lines can still drift. Effort: Medium.
- **Left out:** A repository check that resolves each line pointer under
  `plans/`: it is a new gate, so it needs the user. It also cannot tell a
  moved target from a line that still exists.
- **Wider fix:** None in this item.
  `plans/follow-ups/follow-up-pointers-anchor-on-symbols.md` holds the wider
  fix of this class, symbol anchors in the shared `plans` skill, and it
  waits for the user.
- **Previous examples:** The changes that
  `plans/follow-ups/folder-evidence-line-pointers.md` records: the folder
  evidence branch of 2026-11-20, #465, the warm edit bundle change of
  2026-11-22, the perf follow-up refresh of 2026-12-01, and #662.
- **Related:**
  - [folder-evidence-line-pointers.md](./folder-evidence-line-pointers.md):
    the same class and the same fix, for the pointers that earlier changes
    moved. This record started there. One branch can fix both items.
  - [follow-up-pointers-anchor-on-symbols.md](./follow-up-pointers-anchor-on-symbols.md):
    the same class. Its option C stops new hand-written lines. This item does
    not wait for its decision, because C here keeps a symbol beside each
    line, which suits every answer there.
  - [confined-inputs-line-references.md](./confined-inputs-line-references.md):
    the same class, an item that cites lines that a later change moved. Its
    option B replaces the line ranges of a protocol page with section links.
  - [follow-up-checks-miss-claim-conditions.md](./follow-up-checks-miss-claim-conditions.md):
    the same class of stale item text. Its option D lists the items whose
    **Location** names a file that a change edits, so a run in the moving
    change lists each item whose **Location** pointers that change moved.
  - [closure-read-items-stale-facts.md](./closure-read-items-stale-facts.md):
    the same class and fix. Both record the pointers of
    `vite-renderer-pruning-css-modules.md:9` and `:155` into `fill_uncovered`,
    so one fix must update both items.
  - [follow-up-text-errors-2026-12-03.md](./follow-up-text-errors-2026-12-03.md):
    the same class and fix, for stale facts and line pointers of fifteen other
    items. One branch can fix both items.
- **Recommendation:** C. It fixes every moved pointer and keeps each one easy
  to find after the next move.
- **Action:** fix after merge, apply C, because the pointers are in items
  that the serial-work branch does not edit, and a fixing branch re-resolves
  every pointer at its own head.
