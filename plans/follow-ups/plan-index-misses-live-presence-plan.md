# The plan index misses the live presence plan

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from the branch `calummoore/smaller-json-milestone-11-fix-pass-o7l5`, a fix pass of the smaller catalogue JSON change. A check of `plans/follow-ups/plan-index-drifts-from-plan-status.md` found the gap.
- **Location:** `plans/README.md:9-20`, the list Active Plans, and `plans/live-presence-cursors.md:3`, the status line of the plan.
- **Reason:** The gap came from `main` with #704 and lies outside the change that found it.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Plan index:** the file `plans/README.md`, which lists each plan file under the heading Active Plans or Completed Plans.
  - **Status line:** the first paragraph below the title of a plan file, which starts with `Status:` and says the state of the plan.
- **Background:**
  - A user decision of 2026-10-31 keeps the plan index beside the status lines. `plans/privacy-retention-alignment.md:175-177` records it.
  - The index says: "This index lists the plan files that remain in this branch." Each entry is a link with the plan title, an em dash and a one-line summary in lower case. The Active Plans list at `plans/README.md:11-20` orders the entries by title.
  - Commit `e3f3c91a1`, #704 of 2026-12-04, added `plans/live-presence-cursors.md`, with the title "Live presence and cursors" and the status line `Status: Active. Not started.` It added no index entry. #705, commit `218468b1e`, merged two hours later and added another missing entry, but not this one.
  - The plan adds presence, live cursors, following and live selections to the viewer, on top of the live channel of `docs/protocol/cloud/live-channel.md`. Nothing that these features send is stored.
- **Problem:** `plans/live-presence-cursors.md` has the status Active, but the Active Plans list of `plans/README.md` does not name it on 2026-12-09.
- **Impact if no action:** A reader of the index does not find one active plan.
- **Root question:** How does a reader of the plan index find the live presence plan?
- **Options:**
  - **A.** Add this entry to the Active Plans list of `plans/README.md`, between the entries "Desktop download page" and "Loading states match their content", as Markdown: `- [Live presence and cursors](./live-presence-cursors.md) — show who else looks at a project in the viewer, with live cursors, following and live selections on the live channel.` Let Prettier wrap the line as it wraps the other entries. Cost: the index stays hand-kept, so a later plan can miss it again. Effort: Small.
- **Left out:** Only one direct fix is real. The ways to keep the whole index in step with the status lines, a generated index, a pointer to the status lines or a rule in `AGENTS.md`, are the options of `plan-index-drifts-from-plan-status.md`.
- **Wider fix:** None in this item. Option B of `plans/follow-ups/plan-index-drifts-from-plan-status.md`, a generated index with a drift check, prevents this class, and it waits for the user because it adds a check.
- **Previous examples:** #375, commit `3f01b5f4e` of 2026-11-20, added `plans/commit-ordered-catalogue.md` with the status Active and no index entry. #705 added that entry on 2026-12-04.
- **Related:**
  - [plan-index-drifts-from-plan-status.md](./plan-index-drifts-from-plan-status.md): the same class. Its option B would prevent this gap, and it keeps this gap as a previous example. Neither item waits for the other.
- **Recommendation:** A. It closes the gap at once and keeps the user decision of 2026-10-31.
- **Action:** fix after merge, apply A, because the gap came from `main` with #704 and lies outside the change that found it.
