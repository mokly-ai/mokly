# The viewer keeps slot refs of removed tabs

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-11, from branch `calummoore/agents-panel-m13-agents-panel-aae3`, review finding 2988 of round 7, part 5 of the agents panel work (Milestone 66), with a problem outside the scope that its check found.
- **Location:**
  - `packages/viewer/src/shell/right_panel.tsx` (about line 175) and `root_context.tsx` (`ShellElements.slots`, `hostTabSlot`, about lines 66 and 114): each host tab `id` gets a slot ref, keyed `hostTab:{id}` (call 2966), which the click check of `inHostSlot` reads.
  - `packages/viewer/src/shell/element_refs.ts:7`: the registry, which keeps a record for each name that ever rendered.
  - `packages/viewer/src/shell/nav_scroll.ts:21`: the catalogue's summary refs keep a record for each folder key that ever rendered.
  - The slot containers write `data-mokly-slot` (`packages/ui/src/embedded-layout/host-slot.tsx`).
- **Reason:** The cost grows only when a host changes its tab ids again and again, and the cloud app's one fixed `agent` id adds nothing.

- **Terms:**
  - **Slot ref:** a reference to a host content container, which lets the viewer leave clicks inside it to the host.
- **Background:** A click in host content stays the host's: the shell checks whether the click target lies in a slot container.
- **Problem:** A removed tab clears the element of its ref, but its record stays. A probe registered and detached 1,000 ids and found 1,000 records with no element.
- **Screenshot:** None: the defect shows only as a record count.
- **Impact if no action:** A long-lived viewer whose host rotates tab ids keeps more memory and checks more empty records at each catalogue click.
- **Root question:** How does the viewer recognize host content with work that depends only on the slots that show?
- **Options:**
  - **A.** Prune removed host tab ids from the registry when a new list commits. Effort: Small.
  - **B.** Register each slot element when it mounts, and release it when it unmounts. Effort: Medium.
  - **D.** Ask the DOM and keep no records: `inHostSlot` finds the nearest `[data-mokly-slot]` ancestor of the click target inside this shell's root, so a viewer nested in a host slot still handles its own links. Remove `ShellElements.slots`, `hostTabSlot` and each slot ref that exists only for this check, and update the shell README and call 2966. Effort: Small.
  - **E.** Mark host clicks in the React tree with a callback on each slot container and a `WeakSet` of events, so a portal's link stays the host's too. Effort: Medium.
- **Left out:** A capped registry, because it can drop a mounted slot. Keys by list position, because each position keeps a record.
- **Wider fix:** D. With no records, no slot can leave one behind. B stays the fix for `ElementRefs` itself, which the summary refs of `nav_scroll.ts` also use.
- **Previous examples:** Serve kept released Storybook generations, `plans/follow-ups/storybook-render-listener-leak.md`.
- **Related:** `plans/follow-ups/host-portal-links-open-entries.md`, same code: E here also covers a portal's link.
- **Recommendation:** D. It removes the records instead of managing their life.
- **Action:** fix after merge, apply D, because it reaches slot refs of parts outside Milestone 66, and the cost grows only with tab churn.
