# Compact search activation item cites removed code

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from branch `calummoore/dragging-behavior-5j9f`, a problem that a finding check of its review found outside the diff.
- **Location:** `plans/follow-ups/compact-search-activation.md` (its **Location** and **Background**), `packages/ui/src/embedded-layout/embedded-layout.css:181-193` and `packages/ui/src/top-bar/top-bar.tsx`.
- **Reason:** The branch that found it did not touch the compact search's activation or the files that the item cites.

- **Source:** Review.
- **Category:** Process.
- **Background:** `plans/follow-ups/compact-search-activation.md` records that the open compact search stays open after a catalogue row opens an entry. It cites `packages/viewer/src/viewer/styles.ts:33-47`, which commit `8eb2b9a0f` deleted. It says that the open search hides every other top-bar child and a menu button.
- **Problem:** The open search now lives in `packages/ui/src/embedded-layout/embedded-layout.css`. It keeps the other parts of the bar mounted and laid out under it, and the bar has no menu button. So the item's location, cause and impact text are wrong.
- **Impact if no action:** A reader who picks up the item looks for deleted code and plans against a layout that no longer exists.
- **Root question:** How does the activation item describe the current compact search?
- **Options:**
  - **A.** Correct the item's **Location** and **Background** to the current files and layout, and recheck its problem against the current bar. Effort: Small.
- **Left out:** Deleting the item drops a product bug that may still exist. Only one real approach exists: correct the item.
- **Wider fix:** Option B of `deleted-path-references-have-no-report.md`, which needs the user, because it changes the shared skills. The rule "Keeping an item current" of the `plans` skill covers only a replaced decision or an edited protocol section. The rule for a deleted file is "Removals and renames" of the `git-commit` skill, and its manual search missed this case. B makes `scripts/audit-deletions.sh` of that skill list each line that names a deleted or renamed path, at the change that deletes the file.
- **Previous examples:**
  - `crates/mokly-cli/tests/design_behaviour/fixture.rs:35` names `plans/rust-rebuild.md`, which commit `133782a99`, #247, deleted on 2026-10-30.
  - `packages/viewer/code.md:65-66` names `frames.tsx`, which commit `6d4f4f6cf`, #488, deleted on 2026-11-24.
- **Related:**
  - `plans/follow-ups/compact-search-tab-reaches-covered-controls.md`, the same open search layout.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md): the same file, because that item adds a reverse link to `compact-search-activation.md`, which this item rewrites.
  - [deleted-path-references-have-no-report.md](./deleted-path-references-have-no-report.md): the same class. It names this case as a previous example, and its option B lists each line that names a deleted path, such as `styles.ts`, at the change that deletes the file. Neither item waits for the other.
  - [code-maps-outside-readme-rules.md](./code-maps-outside-readme-rules.md): a weak link, the same page. This item cites a line of the code map `packages/viewer/code.md`, and option D there moves that page to `packages/viewer/src/README.md`. The change that lands second edits the line at its new place. Neither item waits for the other.
  - [follow-up-checks-miss-claim-conditions.md](./follow-up-checks-miss-claim-conditions.md): the same class. This item is a case for its option E, which widens "Keeping an item current" from a replaced decision or an edited protocol section to each change that edits a file that an item cites. Neither item waits for the other.
- **Recommendation:** A. It keeps the item usable.
- **Action:** fix after merge, apply A, because the branch that found it does not touch the compact search's activation.
