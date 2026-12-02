# Cloud compatibility page has stale version claims

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from branch `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`, the outside-the-scope list of its review.
- **Location:** "Version Boundary" in `docs/protocol/cloud/mokly-artifact-compatibility.md` and the receiver's gates in `crates/mkc-mokly-contract/src/manifest.rs`, `crates/mkc-mokly-contract/src/inventory.rs`, and `crates/mkc-mokly-contract/src/index.rs`. `crates/mkc-mokly-contract/src/error.rs` maps their version failures to HTTP 426.
- **Reason:** The gate list is older than the branch that found the discrepancy.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Upload envelope, marker, and index:** the upload metadata `mokly-upload.json` at version 3, the ownership marker `.mokly-export-artifact` at version 3, and the catalogue index `mokly-viewer/index.json` at version 10.
- **Background:** The cloud artifact compatibility page lists the versions that the receiver accepts. Main removed its stale shell-delivery example when it raised the index to v10 in #646.
- **Problem:** The section says that the receiver checks the versions of all three files and answers HTTP 426 for a mismatch. The decision below it lists only the envelope and index gates. The receiver code checks all three versions.
- **Impact if no action:** The page gives two different lists of the receiver's version gates.
- **Root question:** How does the page state every version gate that the receiver applies?
- **Options:**
  - **A.** Name the marker gate in the decision. Effort: Small.
- **Left out:** The receiver code establishes the three gates. Changing them would be a different task.
- **Wider fix:** None. The `documentation` skill already requires that a doc change with the behaviour, and the version inventory of `docs/protocol/mokly-format-versions.md` holds the current numbers.
- **Previous examples:** `plans/follow-ups/changelog-0140-names-old-formats.md`, wrong format versions in `CHANGELOG.md:653`.
- **Recommendation:** A. It makes the decision match the receiver.
- **Related:** `plans/follow-ups/unsupported-version-message-blames-service.md` also omits the marker gate. `plans/follow-ups/receiver-read-model-validation.md` names the same protocol section. [publish-proof-needs-compatible-release.md](./publish-proof-needs-compatible-release.md) ties the publish proof to the same section.
- **Action:** fix after merge, apply A, because the discrepancy is older than the branch that found it and the code establishes the gates.
