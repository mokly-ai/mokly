# Viewer docs and requests disagree on credentials

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-01, from the branch `calummoore/mokly-viewer-responsibilities`: outside the scope of the options check of the plan for the viewer's leftover layers. Corrected on 2026-12-01 on the branch `calummoore/json-data-views-mm0d`: a recorded decision of `docs/protocol/mokly-shell-fences.md` already settles which side is right, so the item no longer waits for the user. Updated on 2026-12-02 on the branch `calummoore/element-inspection-answered-follow-ups-b9o4`: the **Related** link to the deleted item of the private comparison overlay went, because that overlay is gone. A new **Related** link names the item that lists the overlay's leftovers.
- **Location:** `packages/viewer/README.md:203-204`, `docs/protocol/mokly-shell-fences.md:54-61`, `docs/protocol/mokly-comparison-panes.md:33-36`, `packages/viewer/src/standalone/data_source.ts:29-37`, `packages/viewer/src/standalone/shell.tsx:139-141`, `packages/viewer/src/shell/comparison_request.ts:55-59`, `packages/viewer/src/shell/comparison_request.ts:98-103`, `packages/viewer/src/previews/presentation.ts:120-124`, and `packages/viewer/src/standalone/live_source.ts:52-74`.
- **Reason:** The fix edits only the README of `@mokly/viewer`, which the branch that found the mismatch did not change.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Live delivery:** a comparison that Serve prepares on request, as
    opposed to the pinned comparison of a static build.
  - **Standalone shell:** the Browse page that Serve and the static build
    deliver, which reads the catalogue from its own origin.
- **Background:**
  - `packages/viewer/README.md:203-204` says that the viewer "reads no
    cookie, and uses no ambient credential".
  - `docs/protocol/mokly-shell-fences.md:54-61` makes the standalone shell
    send `credentials: "same-origin"` with every read, and an embedded
    viewer send `credentials: "omit"`. Its recorded decision: the standalone
    shell reads only the stub's origin, which can need its cookie, for
    example behind a private preview proxy, and `omit` was rejected because
    such a proxy then rejects every read after the page loads. The code is
    `packages/viewer/src/standalone/data_source.ts:29-37` and
    `packages/viewer/src/standalone/shell.tsx:139-141`, since release 0.19.0.
  - `docs/protocol/mokly-comparison-panes.md:33-36` makes pane documents use
    `credentials: "same-origin"` in live delivery and in the standalone
    shell.
  - These viewer requests send `same-origin`: the Serve selection and its
    renewal, live pane documents, the live render, and the live render
    expiry check. All of them run in the standalone shell.
  - Serve reads no cookie. It checks only the origin and a token header, in
    `crates/mokly-server/src/security.rs:23-34`. A proxy in front of Serve
    can still need its own cookie, which the recorded decision covers.
  - On 2026-12-01 Cal chose an optional host transport for the files that an
    embedded viewer reads itself: element maps, comparison documents, and
    previous versions. With a transport, the host chooses the credentials of
    those reads. `docs/protocol/mokly-shell-fences.md`, section "Host
    Transport", states it.
  - `docs/protocol/mokly-viewer.md:245` says that the viewer reads no
    cookies. That stays true: the standalone shell sends its origin's cookies,
    but no viewer code reads them.
- **Problem:** The README promises no ambient credentials, but the
  standalone shell sends same-origin credentials with every read, as a
  recorded protocol decision requires.
- **Impact if no action:** A reader of the README trusts a promise that the
  standalone shell breaks on purpose.
- **Root question:** How does the viewer README describe the credentials of
  each viewer request?
- **Options:**
  - **A.** Change the README to say that the standalone shell sends
    same-origin credentials with every read, that an embedded viewer omits
    them, and that a host transport chooses the credentials of its reads.
    Effort: Small.
  - **B.** Make every viewer request omit credentials, and edit
    `mokly-shell-fences.md:54-61` and `mokly-comparison-panes.md:33-36`. It
    overturns the recorded decision: a standalone shell behind a private
    preview proxy then fails every read after the page loads. Effort: Medium.
- **Left out:** Changing nothing fails the goal, because the README and the
  requests disagree. Only two approaches exist, because the README and the
  requests agree only when one side changes.
- **Wider fix:** None, because the recorded decision already gives one rule
  for each kind of viewer.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/private-catalogues-lose-changes-and-blocked-cookie-access.md`,
    conflicting options. Its option C needs the standalone shell's
    same-origin reads, which option B here removes.
  - `plans/follow-ups/private-comparison-overlay-leftovers.md`, same lines:
    it lists the stale facts of this item that a later branch updates.
- **Recommendation:** A. The recorded decision keeps the standalone shell's
  same-origin reads, so only the README is wrong.
- **Action:** fix after merge, apply A, because the recorded decision of
  `docs/protocol/mokly-shell-fences.md` settles which side is right, and A
  edits only a README that this branch does not change.
