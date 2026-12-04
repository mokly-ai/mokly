# Host slot portal links reach the viewer

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from finding 9 of the review of the branch
  `calummoore/extract-browse-inspect-panels-gpkr`, which its check moved
  outside the scope.
- **Location:**
  - `packages/viewer/src/shell/store_host_routes.ts`, `hostClick`.
  - `packages/viewer/src/shell/root_context.tsx`, `ShellElements.inHostSlot`.
  - `packages/viewer/src/shell/embedded_viewer.tsx`, the root's `onClick`.
- **Reason:** `origin/main` has the same problem for every host slot. The
  branch only adds `hostTab` as one more slot.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Host slot:** a container of `@mokly/viewer` for content that the host
    app owns, such as `topBarEnd`, `sidePanel`, `changesStart` or `hostTab`.
  - **React portal:** content that React renders in another DOM place, while
    its events still pass up through the React tree where it was declared.
- **Background:** The embedded root handles clicks with a React `onClick`.
  `hostClick` leaves a link alone only when the click target is inside a
  slot's DOM element.
- **Problem:** A host that renders a dialog through a portal from slot
  content sends its clicks through the viewer's React handler from outside
  the slot's DOM. A probe clicked `/view/components/action/` in such a dialog.
  The viewer cancelled the link and proposed `components/action` as its own
  selection. `docs/protocol/mokly-viewer.md` says that the shell never
  reaches into a slot's DOM or event handlers.
- **Impact if no action:** A link in a host dialog can open a catalogue entry
  in place of the host's destination.
- **Root question:** How can host links keep their normal action wherever the
  host renders them?
- **Options:**
  - **A.** Ignore clicks whose DOM target is outside the viewer root. It
    covers dialogs under the document body only. Effort: Small.
  - **B.** Mark clicks that pass through a host slot in React, and let the
    viewer leave them alone. It covers inline content and portals. Effort:
    Medium.
  - **C.** Viewer links opt into catalogue navigation explicitly. Effort:
    Large.
- **Left out:** A host that stops propagation itself, because every host
  would carry the burden.
- **Wider fix:** B. One ownership check covers each slot and its portals.
- **Previous examples:** `f08d02dfb` moved the host-link check from a DOM
  selector to slot refs, and kept DOM containment.
- **Recommendation:** B.
- **Action:** fix after merge, apply B, because the problem is already on
  `origin/main` for every slot.
