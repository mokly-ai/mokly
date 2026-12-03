# A viewer-only change rewrites the contract fixtures

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-03, from branch `calummoore/dragging-behavior-5j9f`, the blocked wider fix of review finding 5.
- **Location:** `xtask/scripts/mokly-fixtures.mjs` (the generator and its drift check), `crates/mokly-cli/src/viewer_assets.rs:7` (`MOKLY_VIEWER_DIST`), `packages/mokly/src/runtime.mjs:52` (the shim always sets that variable), `crates/mkc-mokly-contract/fixtures/` and its README, `docs/protocol/cloud/mokly-fixture-regeneration.md:4` and `:25-26`, and `docs/protocol/cloud/mokly-artifact-compatibility.md:137-148` and `:210-211`.
- **Reason:** The fix changes two requirements of `docs/protocol/cloud/mokly-fixture-regeneration.md`, which say that the fixtures use the workspace viewer client, so it needs a decision.

- **Source:** Review.
- **Category:** Process.
- **Terms:**
  - **Contract fixtures:** the golden archives and JSON files under `crates/mkc-mokly-contract/fixtures/`. `cargo xtask mokly-fixtures` builds them from the workspace Mokly build, and the cloud contract tests read them.
  - **Drift check:** `cargo xtask mokly-fixtures --check` in the `cloud-fixtures` suite. It rebuilds the fixtures and fails when one byte differs.
  - **Viewer client:** the files under `mokly-viewer/client/`, `mokly-viewer/shell.css` and the fonts that every export carries. The cloud stores and serves them unchanged and parses none of them.
- **Background:** The export fixtures embed the workspace viewer client. So a change that touches only viewer markup or styles changes all ten fixture files: the `shell.css` or `shell.js` digest, every inventory and checksum file, and `deploymentId`, a digest over every written file (`crates/mokly-static/src/identity.rs:43-50`). Of 21 fixture changes on `main` from 2026-11-20 to 2026-12-03, 10 changed only these viewer files and `deploymentId`, and 7 came from releases.
- **Problem:** Two branches that change the viewer, or a branch and a release, conflict in all ten fixture files, four of them binary archives. Each conflict needs a merge of `main` and a regeneration from the merged source, although the cloud contract did not change. Branch `calummoore/dragging-behavior-5j9f` met this twice: its `packages/ui/src/top-bar/top-bar.css` change conflicted with the 0.25.0 and 0.25.1 releases on `main`.
- **Impact if no action:** Every viewer-only branch keeps rewriting the fixtures and keeps meeting binary merge conflicts with other branches and releases.
- **Root question:** How do the contract fixtures change only when the producer output that the cloud reads changes?
- **Options:**
  - **A.** Keep the rule: merge `main` and regenerate on each conflict, as the repository rules say. Effort: Small.
  - **B.** Build the fixture export with a frozen viewer client kept beside the frozen fixture sources. The producer still computes every digest and the deployment ID, so nothing is normalized after the build. The generator needs its own way to pass the frozen client, because the shim always sets `MOKLY_VIEWER_DIST`. Cost: the two requirements of `mokly-fixture-regeneration.md` change, the fixtures stop covering the current client file set, and the frozen copy adds about 860 KB of committed files. Effort: Medium.
  - **C.** Add a CI job that merges `main` into each open branch whose fixtures conflict, regenerates them and pushes. Cost: it needs a push credential that starts CI, its pushes race with the agent that owns the branch, and a conflict between two producer format changes still needs a person. Effort: Large.
- **Left out:** Normalizing the viewer fields after the build copies the producer, which the regeneration contract forbids. A `.gitattributes` merge driver lives in each clone's Git configuration, so the GitHub pull request still shows the conflicts.
- **Wider fix:** B, with option C of `plans/follow-ups/release-changes-contract-fixture-bytes.md` for the release share. No option removes the whole class while committed golden files stay, because two branches that change the producer output both change the golden record.
- **Previous examples:** Releases 0.24.0 (`66b35ddd8`), 0.25.0 (`5cec8d4f2`) and 0.25.1 (`299a98e11`), and both commits of branch `calummoore/dragging-behavior-5j9f`, regenerated these fixtures.
- **Related:** `plans/follow-ups/release-changes-contract-fixture-bytes.md`, the same class for the release share, from the version number in the native binary. The two fixes are independent and together remove most fixture conflicts.
- **Recommendation:** B. It removes the viewer-only share, the larger one, without a credential or a CI job.
- **Action:** ask the user, because B changes two requirements of `docs/protocol/cloud/mokly-fixture-regeneration.md`.
