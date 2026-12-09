# A Props preview cannot load a generated document by a relative path

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** Low. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-23, from the branch
  `calummoore/canvas-redesign-m11-canvas-stage-in-knaz`.
- **Location:** the temporary preview route
  `/mokly-viewer/components/renders/{render-id}/` in
  `docs/protocol/mokly-runtime.md:139`, and its callers in
  `packages/viewer/src/shell/component_controls.tsx`
- **Reason:** Milestone 11 saw it while it moved Props edits onto every shown
  frame. It looks older than that milestone, so the milestone did not change
  it.

- **Source:** Implementation.
- **Category:** Product bug.
- **Terms:**
  - **Props preview:** the temporary document that `mokly serve` renders when
    a reader edits a component's props in the viewer.
- **Background:** A Props preview lives under its own render path. The saved
  documents of the catalogue live under their generated paths.
- **Problem:** When a Props preview loads another generated document by a
  relative path, the request resolves under the render path and gets a 404.
  Two ownership tests allow this 404, so no test fails.
- **Impact if no action:** A component whose preview loads a sibling document,
  such as a frame or a linked page, shows a broken resource while a reader
  edits its props.
- **Root question:** Which base must a Props preview resolve relative paths
  against?
- **Options:**
  - **A.** Reproduce it first, then make the preview resolve relative paths
    against the saved variant's generated path, for example with a base
    element or a route alias. Change the runtime page. Effort: Small.
  - **B.** Change nothing, and name the limit in the runtime page. Effort:
    Small.
- **Left out:** Copying every generated document under each render path,
  because a preview is temporary.
- **Wider fix:** A.
- **Previous examples:** None found.
- **Related:**
  - [The item `control-preview-map-has-no-address.md` at commit `a7de1e979`](https://github.com/mokly-ai/mokly/blob/a7de1e9793026f55f151848aa407cfa9dd13f9b6/plans/follow-ups/control-preview-map-has-no-address.md):
    the same path space. Cal chose option E there, with the path of its
    option A, on 2026-12-04, so a preview's map lives at
    `/mokly-viewer/components/renders/{render-id}/elements.json`, outside
    the `static/` prefix of the bundle's files. Milestone 7 of
    [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md#milestone-7-element-selection-in-the-viewer) built E, so Serve answers that path, and
    it deleted that item. A route alias of A here would sit in the same
    space. The alias and the map path must not meet.
- **Recommendation:** A, after a reproduction. A preview then loads what the
  saved variant loads.
- **Action:** ask the user after a reproduction, because the cause and its age
  are not confirmed.
