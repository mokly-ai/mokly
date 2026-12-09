# Smoke tests never serve a probe from an older CLI

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from the branch `calummoore/mokly-desktop-preview-error-13rm`, review finding 1, wider fix C.
- **Location:** `crates/mkc-mokly-contract/fixtures/dogfood.tar.gz`, `infra/scripts/smoke-images.py`, `packages/desktop/src/_tests_/viewer.ts`, `packages/app/src/_tests_/publication-runtime.ts`.
- **Reason:** A pinned older export changes the separate desktop smoke test and its fixture tooling, which is larger than the review fix of the branch.

- **Terms:**
  - **Frame probe:** The script at `/mokly-viewer/client/frame-probe.js` that each published page loads. It answers the viewer from inside the frame.
- **Background:** The Mokly Cloud catalogue server answers the probe path of each publication with the probe of its own deploy, by the user decision of 2026-12-02. `MKC_FRAME_PROBE_FILE` names that probe. The requirement in `docs/protocol/cloud/desktop-app.md`, section "Screen Frames", is that a publication that any admitted CLI made reaches the desktop shell with no republish. The contract fixtures come from the workspace CLI and a frozen copy of the browser build of `@mokly/viewer`, `crates/mkc-mokly-contract/fixtures/viewer-client.tar.gz`. That copy holds the probe, and it changes only when `node xtask/scripts/mokly-fixtures.mjs --refresh-viewer` replaces it. So the probe in `dogfood.tar.gz` can differ from the probe that the server sends, while the page data comes from the current CLI.
- **Problem:** No test uploads page data and a probe from an older CLI and checks that the shell mounts the frames. The publication smoke and the image smoke now use a distinct uploaded probe, but the page data is still from the current build.
- **Impact if no action:** A change to the page data that the probe reads can break stored publications, and no test fails.
- **Root question:** Which test proves that a publication from an older admitted CLI shows its frames in the desktop shell?
- **Options:**
  - **A.** Keep the distinct-bytes checks only. Effort: Small.
  - **C.** Commit a pinned export from an older admitted CLI. Publish it in the desktop smoke and the image smoke, and check that the frames are ready. The desktop smoke must also run the catalogue server with `MKC_FRAME_PROBE_FILE`, which `packages/app/src/_tests_/publication-runtime.ts` now sets. Effort: Medium.
- **Left out:** A static comparison of page data formats does not prove that the frames mount.
- **Wider fix:** C. A fixture that does not come from the current build keeps both sources of the probe apart.
- **Previous examples:** `plans/follow-ups/json-gzip-route-test-gaps.md`: a route test could pass when the server returned the wrong representation.
- **Related:** `plans/follow-ups/frame-probe-script-follows-an-authored-base.md`: a weak link. It uses the same `dogfood.tar.gz`. After its option D, exports from older CLIs keep the old script position, which the pinned older export of this item would test.
- **Recommendation:** C. It tests the requirement at the level where it shows.
- **Action:** fix after merge, apply C, because it changes the separate desktop smoke test.
