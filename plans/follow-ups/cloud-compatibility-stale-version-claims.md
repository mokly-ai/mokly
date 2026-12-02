# Cloud compatibility page has stale version claims

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from branch `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`, the outside-the-scope list of its review.
- **Location:** `docs/protocol/cloud/mokly-artifact-compatibility.md:14-17` and lines 119-127 (section "Version Boundary"), `docs/protocol/mokly-shell-delivery.md:22`, and the receiver's gates: `crates/mkc-mokly-contract/src/manifest.rs:66` (envelope 3), `crates/mkc-mokly-contract/src/inventory.rs:59-70` (marker 3), and `crates/mkc-mokly-contract/src/index.rs:30` (index 9), all answered with HTTP 426 at `crates/mkc-mokly-contract/src/error.rs:143`.
- **Reason:** Both sentences are older than the branch that found them, which changed no line near them.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Upload envelope, marker, and index:** the three files of an upload that the Mokly Cloud receiver gates by version: the upload metadata `mokly-upload.json` (envelope 3), the export ownership marker `.mokly-export-artifact` (marker 3), and the catalogue index `mokly-viewer/index.json` (index 9).
- **Background:** `docs/protocol/cloud/mokly-artifact-compatibility.md` is the cloud page that lists the Mokly artifacts and versions that the cloud reads, and the version gates of its receiver.
- **Problem:**
  - Lines 14-17 give, as an example of a Mokly prose page that names another number, "`schemaVersion: 8` for the index in Mokly shell delivery". `docs/protocol/mokly-shell-delivery.md` names the catalogue index v9 (line 22 and line 72), so the example is stale.
  - Lines 119-122 say that the receiver accepts only envelope 3, marker 3, and index 9, and that it answers HTTP 426 for every other marker version. Line 127 then says "the envelope 3 and index 9 gates are the only version gates", which leaves out the marker gate. The receiver code has all three gates (see Location).
- **Impact if no action:** A reader of the page sees a version example that no page names, and a decision that contradicts the gate list a few lines above it.
- **Root question:** How does the page state the receiver's version gates and its example of another number without a contradiction?
- **Options:**
  - **A.** Remove the stale example from lines 14-17, and keep the rule that the cloud requires index 9 whatever a prose page says. No protocol page names another index number today, so there is no replacement example. Name the marker gate in the decision at line 127. Effort: Small.
- **Left out:** Fewer than three approaches are real: the two sentences are facts that are either true or stale, and the code of the receiver decides the gates.
- **Wider fix:** None. The `documentation` skill already requires that a doc change with the behaviour, and the version inventory of `docs/protocol/mokly-format-versions.md` holds the current numbers.
- **Previous examples:** `plans/follow-ups/changelog-0140-names-old-formats.md`, wrong format versions in `CHANGELOG.md:653`.
- **Recommendation:** A. It corrects both sentences with no behaviour change.
- **Related:** `plans/follow-ups/unsupported-version-message-blames-service.md`: its background repeats the gate list without the marker gate, so update it with this fix. `plans/follow-ups/receiver-read-model-validation.md`: its Location names the section "Version Boundary" that holds both sentences.
- **Action:** fix after merge, apply A, because the sentences are older than the branch that found them and need no decision.
