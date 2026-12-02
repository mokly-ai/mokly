# Two validators check the shape of a probe ready reply

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-27, from the review of branch `calummoore/preview-loading-issue-lcbo` (finding 12, wider fix).
- **Location:** `packages/frame/src/adapters/earlier_probe.ts`, `packages/frame/src/probe/schema.ts`.
- **Category:** Code structure.

- **Background:** `postMessageAdapter` accepts a version 5 `ready` through the wire schema, and a version 4 or version 3 `ready` through its own check in `earlier_probe.ts`. The wire schema's `envelope` already takes the version as a parameter, for the version 4 session. Both checks test the channel, the nonce, and the exact fields.
- **Problem:** The two checks can drift apart. A test now covers the version 3 check, but nothing keeps the two in step.
- **Impact if no action:** A later change to one check can accept a reply that the other rejects.
- **Root question:** How can every wire version share one rule for the envelope of a reply?
- **Options:**
  - **A.** Reuse the version-aware envelope check for `ready` replies in versions 3, 4, and 5. Effort: Medium.
- **Left out:** A test for the class of drift. It needs the user's approval and a shared check removes the drift itself.
- **Wider fix:** A.
- **Previous examples:** None found.
- **Related:**
  - [frame-wire-version-names-two-request-sets.md](./frame-wire-version-names-two-request-sets.md): the same code. Its options B and E change the shape of `ready`, and its option C adds a version 6 `ready`, so the checks that A merges change with them.
  - [unused-frame-probe-wire-constant.md](./unused-frame-probe-wire-constant.md): the same wire version check in `packages/frame/src/probe/schema.ts`. Its option C reads the current version from a constant that `@mokly/model` generates, and option A here shares the envelope check. One branch can do both. Neither item waits for the other.
- **Recommendation:** A.
- **Action:** fix after merge, apply A, because it touches the current wire schema.
