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
- **Wider fix:** None. The `plans` skill's rule for keeping an item current already applies when a change edits a cited file.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/compact-search-tab-reaches-covered-controls.md`, the same open search layout.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md): the same file, because that item adds a reverse link to `compact-search-activation.md`, which this item rewrites.
- **Recommendation:** A. It keeps the item usable.
- **Action:** fix after merge, apply A, because the branch that found it does not touch the compact search's activation.
