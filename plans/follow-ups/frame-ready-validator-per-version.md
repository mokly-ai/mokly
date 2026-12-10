# Two validators check the shape of a probe ready reply

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-27, from the review of branch `calummoore/preview-loading-issue-lcbo` (finding 12, wider fix).
- **Location:** `packages/frame/src/adapters/earlier_probe.ts`, `packages/frame/src/probe/schema.ts`.
- **Category:** Code structure.

- **Background:** `postMessageAdapter` accepts a version 6 `ready` through the wire schema and versions 5, 4, and 3 through its own check in `earlier_probe.ts`. The wire schema's `envelope` already takes the version as a parameter, for the version 5 and 4 sessions. Both checks test the channel, the nonce, and the exact fields.
- **Problem:** The two checks can drift apart. A test now covers the version 3 check, but nothing keeps the two in step.
- **Impact if no action:** A later change to one check can accept a reply that the other rejects.
- **Root question:** How can every wire version share one rule for the envelope of a reply?
- **Options:**
  - **A.** Reuse the version-aware envelope check for `ready` replies in versions 3 through 6. Effort: Medium.
- **Left out:** A test for the class of drift. It needs the user's approval and a shared check removes the drift itself.
- **Wider fix:** A.
- **Previous examples:** None found.
- **Related:**
  - [static-tabs-mix-held-details.md](./static-tabs-mix-held-details.md): the same reply, under its option C only. That option adds a document key to the `ready` reply and raises the wire version of the frame probe, so one more version shares the envelope check that A here builds. The change that lands second adapts.
  - Main's #667 review found a stale Rust frame wire constant on 2026-12-02.
    The index 11 branch had already removed that constant on 2026-12-01,
    when it moved the per-entry fields from index 10 to entry detail 5.
    `@mokly/frame` still owns the envelope version that this item checks.
- **Recommendation:** A.
- **Action:** fix after merge, apply A, because it touches the current wire schema.
