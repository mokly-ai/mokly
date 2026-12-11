# An item cites a moved Done when line

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-11, from the finding checks of the review of the branch `calummoore/agents-fh6g`, which listed both problems outside its scope. Narrowed on 2026-12-11 by the merge of `main` into the agents panel branch: PR #829 had already fixed the viewer credential pointers of the private comparison overlay item and closed the credential item, so one problem remains.
- **Location:** The **Location** and the **Background** of `plans/follow-ups/follow-up-text-errors-2026-12-08.md`. Both cite `design-copies-of-package-parts.md:71`.
- **Reason:** The pointer was already on `origin/main` before that branch, and its review covered its own diff.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Line pointer:** a `path:line` reference in a follow-up item.
- **Background:**
  - The 2026-12-08 follow-up cites `design-copies-of-package-parts.md:71` twice for the **Done when** field. The field was at line 69 when PR #848 merged. It is at line 70 after the agents panel branch's **Related** entry.
- **Problem:** Both pointers name a line past the end of the item.
- **Impact if no action:** A reader cannot find the completion condition that the follow-up asks them to update.
- **Root question:** How does the 2026-12-08 follow-up point at the completion condition that it means?
- **Options:**
  - **A.** Change `design-copies-of-package-parts.md:71` to `:70` in both places of `follow-up-text-errors-2026-12-08.md`. Effort: Small.
- **Left out:** Only one direct fix is real. The shared pointer form is the open question of `follow-up-protocol-pointers-by-section.md`.
- **Wider fix:** None in this item. Option J of `follow-up-protocol-pointers-by-section.md` names the slot or quotes the words beside each pointer into another item, and it waits for the user.
- **Previous examples:** `follow-up-line-references-drift.md` records 125 pointers that #789 moved.
- **Related:**
  - [follow-up-protocol-pointers-by-section.md](./follow-up-protocol-pointers-by-section.md): the shared wider fix, its option J. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md): option A corrects its two pointers.
  - [follow-up-line-references-drift.md](./follow-up-line-references-drift.md): a weak link, the same class of moved pointers. Neither item waits for the other.
- **Recommendation:** A. It points both entries to the completion condition they describe.
- **Action:** fix after merge, apply A, because the pointer was outside the scope of the branch that found it.
