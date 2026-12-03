# Serial-work change moved follow-up line pointers

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from the review of the branch
  `calummoore/conductive-serial-work-in-base-prepare-m8mn` and its finding
  checks, which listed the 16 recorded pointers. The second fresh item check
  of its review fixes found the unlisted spans. This record started in
  `plans/follow-ups/folder-evidence-line-pointers.md` and moved here, because
  that item would have passed 300 lines.
- **Location:** `plans/follow-ups/serve-sidecar-prestart.md:9` and line 41,
  `plans/follow-ups/root-switch-reap-wait.md:10` and line 45,
  `plans/follow-ups/serve-pause-warm-head.md:11` and line 75,
  `plans/follow-ups/capture-totals-use-extra-handoff.md:6`,
  `plans/follow-ups/in-process-resolution-coherence.md:13` and line 53, and
  `plans/follow-ups/installed-module-watch-paths.md:16` and lines 64, 159,
  and 161. About 50 more shifted spans in about 30 items under
  `plans/follow-ups/` have no list.
- **Reason:** The serial-work branch recorded these pointers in place of
  fixing them, because the re-anchoring is mechanical work outside the
  purpose of that change, and a fixing branch re-resolves every span at its
  own head.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Line pointer:** a `path:line` code span in a follow-up item under
    `plans/follow-ups/` that names a place in the code.
  - **Serial-work change:** the change of 2026-12-03 on the branch above. It
    added a root bound to the sidecar pool, removed the side bound of the
    comparison, and moved the class-map pass out of
    `crates/mokly-render/src/bundle.rs`.
- **Background:**
  - Follow-up items name code places as line pointers. The follow-up layout
    asks for "Each file path and line" in the **Location** field.
  - The serial-work change edited source files and README files of
    `crates/mokly-cli`, `crates/mokly-compare`, `crates/mokly-render`, and
    `crates/mokly-sidecar`. So pointers into these files moved.
  - Its review and finding checks listed 16 pointers in 6 items. Their
    targets at the branch head `7701d9834`:
    - `serve-sidecar-prestart.md:9` and line 41 cite
      `crates/mokly-sidecar/src/pool_exchange.rs:60` for
      `Pool::request_call`. The change moved it to line 63.
    - `root-switch-reap-wait.md:10` and line 45 cite `pool_exchange.rs:82`
      for the `self.spawn` call of `Pool::request_call`. The change moved it
      to line 87.
    - `serve-pause-warm-head.md:11` and line 75 cite `pool_exchange.rs:39`
      for `cancel_requests`. The change moved it to line 42.
    - `capture-totals-use-extra-handoff.md:6` cites
      `crates/mokly-cli/src/render_counts.rs:13` to `:52` for
      `CaptureCounts`, its `pending` slot, and `observer`, and `:82` for
      `CountedComparison`. The change added four `use` lines above
      `CaptureCounts`, so the targets are now lines 17 to 56 and line 86. The
      same item line also cites `render_runtime.rs`, which
      `folder-evidence-line-pointers.md` records.
    - `in-process-resolution-coherence.md:13` and line 53 cite
      `crates/mokly-render/src/bundle.rs:66` for the evidence check of
      `describe`, the call of `physical_inputs::current`. On `main` that
      check was at line 72, so the pointer was already wrong. The change
      moved the check one line, to line 71.
    - `installed-module-watch-paths.md:16` cites `bundle.rs:199` and line
      209, and its line 64 cites `bundle.rs:173` for `finish`. They were
      already wrong on `main`, because `finish` lives in
      `crates/mokly-render/src/bundle_finish.rs`. There `bundle_finish::finish`
      starts at line 16, and it builds the resolution files at line 46 and
      the resolution directories at line 56. The change did not edit that
      file.
    - `installed-module-watch-paths.md:159` cites `bundle.rs:257` and line
      272 for the class-map pass, which drops the watch result of its
      compiles. Its line 161 cites line 262 for a CSS Module that only that
      pass compiles. On `main` the two compiles of the pass were at lines 249
      and 263, so these pointers were already off.
    - The change moved that pass into
      `crates/mokly-render/src/bundle_class_maps.rs`. There `roots` calls
      `ClassMapCompiler::class_maps` for a head attempt at line 76. For a
      base attempt it runs `ClassMapWorker::stylesheet`, at line 106, over
      the roots, and that worker keeps only the class maps. `class_maps`
      compiles an uncovered CSS Module at line 57.
  - This record lists only part of the pointers that the change moved. The
    same diff shifted about 50 more pointer spans in about 30 items, which
    this item does not list. For example:
    - `serve-sidecar-prestart.md:8` and line 38 cite
      `crates/mokly-sidecar/src/pool.rs:125` for `Pool::spawn`, which is now
      at line 133.
    - `css-evidence-skips-frame-documents.md` and `mixed-case-public-html.md`
      cite lines of `crates/mokly-compare/src/comparison_resources.rs` that
      moved 7 lines up.
    - Ten items cite lines of the README files of the four crates.
  - Two methods find all of them at the head of the fixing branch:
    - Re-resolve each `path:line` span under `plans/follow-ups/` by its
      symbol.
    - Or apply the hunks of `git diff -U0` between the commit that wrote a
      span and the head to that span. A span inside a changed hunk needs its
      symbol.
- **Problem:** 16 recorded line pointers in 6 follow-up items cite wrong
  source lines at `7701d9834`. The serial-work change moved 8 of them, and 8
  were already wrong on `main`. About 50 more spans in about 30 items shifted
  with the same diff, and no list names them.
- **Impact if no action:** A reader who follows such a pointer opens the
  wrong code and must search for the target. A wrong pointer can also
  mislead a fix.
- **Root question:** How do the items whose pointers the serial-work change
  moved get true source pointers again?
- **Options:**
  - **A.** Leave the pointers. The prose stays correct, and the cited files
    resolve, but a reader opens the wrong lines. Effort: Small.
  - **B.** In a later branch, re-anchor the 16 recorded pointers and the
    unlisted spans at that branch's commit, with one of the two methods
    above. Cost: the next move can break them again. Effort: Medium.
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
- **Recommendation:** C. It fixes every moved pointer and keeps each one easy
  to find after the next move.
- **Action:** fix after merge, apply C, because the re-anchoring is mechanical
  work outside the purpose of the serial-work change, and a fixing branch
  re-resolves every span at its own head.
