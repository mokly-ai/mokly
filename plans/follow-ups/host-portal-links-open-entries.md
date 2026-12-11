# A host's portal link opens a catalogue entry

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-11, from branch `calummoore/agents-panel-m13-agents-panel-aae3`, a problem outside the scope that the check of review finding 2988 of round 7 found.
- **Location:**
  - `packages/viewer/src/shell/root_context.tsx:114`: `inHostSlot` treats host content as what lies inside a slot container in the DOM.
  - `packages/ui/src/embedded-layout/embedded-layout.tsx:202`: the shell's `onClick`, which React's events reach also from a portal that a host draws in a slot.
  - `docs/protocol/mokly-viewer-api.md` ("Host Tab", the host slot rule): the shell never reaches into a slot's content.
- **Reason:** It needs a plain catalogue link in a popover or a menu that a host draws through a portal, and the cloud app draws none today.

- **Terms:**
  - **Portal:** React content that a component draws in another place of the page, such as a popover at the end of the body.
- **Background:** A click in host content stays the host's, so the shell does not open an entry for a link there.
- **Problem:** A link that host content draws through a portal lies in no slot container, so the shell takes its click and opens the entry.
- **Screenshot:** In a host tab's popover drawn through a portal, the box marks a plain catalogue link whose press opens the entry in the viewer.
- **Impact if no action:** A host's own link can move the viewer when the host meant to handle it.
- **Root question:** How does the shell leave every click of host content to the host, also from a portal?
- **Options:**
  - **A.** Mark host clicks in the React tree: each slot container calls back for each click that passes through it, and the shell's `onClick` skips those events. Effort: Medium.
  - **B.** State that a host's portal content must stop its own clicks. Effort: Small.
- **Left out:** A check of the DOM alone, because a portal's content lies outside every slot. Fewer than three approaches are real, because either the shell knows the click's source or the host stops it.
- **Wider fix:** A. The React tree knows each click's source, wherever the DOM puts it.
- **Previous examples:** None found.
- **Related:** `plans/follow-ups/viewer-slot-refs-outlive-tabs.md`, same code: its option E is A here.
- **Recommendation:** A. No host needs to know the shell's click rule.
- **Action:** fix after merge, apply A, because no host draws such a link today.
