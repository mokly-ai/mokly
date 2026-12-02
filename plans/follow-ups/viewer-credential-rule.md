# Viewer docs and requests disagree on credentials

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-01, from the branch `calummoore/mokly-viewer-responsibilities`: outside the scope of the options check of the plan for the viewer's leftover layers.
- **Location:** `packages/viewer/README.md:203-204`, `docs/protocol/mokly-shell-fences.md:52-54`, `docs/protocol/mokly-comparison-panes.md:36-38`, `packages/viewer/src/shell/comparison_request.ts:58`, `packages/viewer/src/shell/comparison_request.ts:101`, `packages/viewer/src/previews/presentation.ts:173-177`, and `packages/viewer/src/standalone/live_source.ts:52-64` and `:70-75`.
- **Reason:** One answer changes a protocol requirement, and no recorded decision says which side is right.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Live delivery:** a comparison that Serve prepares on request, as
    opposed to the pinned comparison of a static build.
- **Background:**
  - `packages/viewer/README.md:203-204` says that the viewer "reads no
    cookie, and uses no ambient credential".
  - `docs/protocol/mokly-shell-fences.md:52-54` makes the standalone shell
    send `credentials: "same-origin"` with every read, and an embedded viewer
    send `credentials: "omit"`.
  - `docs/protocol/mokly-comparison-panes.md:36-38` makes pane documents use
    `credentials: "same-origin"` in live delivery.
  - These viewer requests send `same-origin`: the Serve selection and its
    renewal, live pane documents, the live render, and the live render
    expiry check.
  - Serve reads no cookie. It checks only the origin and a token header, in
    `crates/mokly-server/src/security.rs:23-34`.
  - Since PR #289 (`b1c6d6be4`), the standalone shell sends `same-origin` on
    purpose. `docs/protocol/mokly-shell-fences.md:54-57` records the decision
    and rejects `omit`, because a private preview proxy then rejects every
    read. So option B now reverses that recorded decision, and its cost is a
    standalone shell behind such a proxy. The Recommendation below predates
    that decision. Check its options again before you act on it.
- **Problem:** The README promises no ambient credentials, but live requests
  send them. The pane contract gives no reason for `same-origin`.
- **Impact if no action:** A reader of the README trusts a promise that live
  requests break.
- **Root question:** Which credentials does each viewer request send?
- **Options:**
  - **A.** Change the README to say that live Serve requests send
    same-origin credentials. Effort: Small.
  - **B.** Make every viewer request omit credentials, and edit
    `mokly-comparison-panes.md:36-38`. Effort: Medium.
- **Left out:** Changing nothing fails the goal, because the README and the
  requests disagree.
- **Wider fix:** B, because one rule then serves every request.
- **Previous examples:** None found.
- **Related:**
  - [static-pane-deployment-mix.md](./static-pane-deployment-mix.md): the
    same request file, `packages/viewer/src/shell/comparison_request.ts`.
    Its options A, D, and F add deployment and pane reads that follow the
    credential rule that this item decides. Neither item waits for the other.
  - [static-stage-frame-deployment-mix.md](./static-stage-frame-deployment-mix.md):
    its option A adds a deployment read, which follows the credential rule
    that this item decides. Both items name
    `docs/protocol/mokly-shell-fences.md`. Neither item waits for the other.
- **Recommendation:** B. Serve reads no cookie, so one rule costs nothing in
  behaviour and keeps the README true.
- **Action:** ask the user, because B changes a protocol requirement.
