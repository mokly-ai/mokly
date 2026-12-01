# Frame README overstates the version rejection

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from review round 1 of pull request #636, branch `calummoore/embedded-access-renewal-by-request-fvgi`, a problem outside its scope.
- **Location:** `packages/frame/README.md:215-217`, the Key Code entry of `src/adapters/earlier_probe.ts`.
- **Reason:** The README line came from the earlier version work, not from the access change that the review covered.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Wire version:** the `version` field of each message on the frame probe channel `mokly-frame-probe`. The current adapter and probe speak version 4.
  - **`version` rejection:** the `FrameErrorCode` `version` with which a mount rejects when its page's probe speaks an earlier wire version that the adapter recognizes.
- **Background:** After each load, `postMessageAdapter` sends the version 4 `hello`, and also the version 3 `hello` and `dispose` from `packages/frame/src/adapters/earlier_probe.ts`. A version 3 `ready` rejects the mount with `version`. `docs/protocol/mokly-frame-probe-wire.md`, section "Wire Protocol v4", states this rule for version 3 only. Releases before the version 3 probe ran `/mokly-viewer/client/inspector.js` on the channel `mokly-inspector` with wire version 2, as `docs/guides/start/upgrade.md`, section "Upgrade to the frame probe", says. That script accepted only its own channel and version, so it answers neither handshake.
- **Problem:** The README entry says that `postMessageAdapter` "rejects a page from an earlier Mokly with `version`". Only a page whose probe speaks version 3 gets `version`. A page from an older release answers nothing, so its mount rejects with `timeout` after the 5,000 ms limit of `docs/protocol/mokly-frame-adapter.md`.
- **Impact if no action:** A reader of the README expects the `version` error for every old page and misreads a timeout on an older page as a network or hosting fault.
- **Root question:** How does the frame README name which pages get the `version` rejection?
- **Options:**
  - **A.** Narrow the entry to the words of `docs/protocol/mokly-frame-adapter.md:111-112`: a page whose probe speaks "an earlier wire version that the adapter recognises". The README then keeps a second copy of the rule. Effort: Small.
  - **B.** Remove the claim from the entry and link the version rules of `docs/protocol/mokly-frame-probe-wire.md`, section "Wire Protocol v4", so the README keeps no copy of the rule. The reader follows one more link. Effort: Small.
  - **C.** Make the adapter also recognize older probes and reject them with `version`. This changes the adapter and the probe wire rule, and needs a decision on which older versions to recognize. Effort: Medium.
- **Left out:** None.
- **Wider fix:** None, because the `documentation` skill rule "Each fact lives in one place. Other docs link to it." is already in force.
- **Previous examples:** `docs/protocol/mokly-frame-access.md`, section "Access Channel", had the same claim. The commit that adds this item replaces it with a link to the probe wire rules.
- **Related:** `plans/follow-ups/frame-ready-validator-per-version.md`, same file `earlier_probe.ts`, which this README entry describes. Its option A changes the `ready` check there, and option C here would add older versions there. Make the two changes together if both are chosen.
- **Recommendation:** B. It fixes the line and keeps one home for the version rule.
- **Action:** fix after merge, apply B, because the line is outside the reviewed change and costs a reader little.
