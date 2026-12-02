# Catalogue server starts without its frame probe

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from the branch `calummoore/mokly-desktop-preview-error-13rm`, review item 3.
- **Location:** `crates/mkc-catalogue-server/src/frame_probe.rs` (`FrameProbe::load`), `crates/mkc-config/src/capabilities.rs`, the section "Frame Probe" of `docs/protocol/cloud/catalogue-hosting.md`.
- **Reason:** The change adds a startup failure, and the always-on rules require the user to approve a new rejection or gate.

- **Terms:**
  - **Frame probe:** The script at `/mokly-viewer/client/frame-probe.js` that each published page loads. It answers the viewer from inside the frame.
- **Background:** The catalogue server reads its frame probe once at startup from `MKC_FRAME_PROBE_FILE`. When the setting is absent, or the file is empty or unreadable, it logs one warning and serves each publication's uploaded probe. The agent chose this fallback on 2026-12-02 as its own design call, not as a user decision. The catalogue image sets the setting.
- **Problem:** In a deployed environment, the fallback brings back the defect that the probe swap fixes. Probes from Mokly 0.23.0 or earlier never answer the desktop host, so desktop frames fail while the server only logs a warning.
- **Impact if no action:** A broken image or setting ships, and desktop previews fail for older publications with no failed rollout.
- **Root question:** What does a deployed catalogue server do when it has no readable frame probe?
- **Options:**
  - **A.** Keep the warning and the fallback in every environment. Effort: Small.
  - **B.** Outside `MKC_ENV=development`, stop at startup when the probe is absent, empty or unreadable, and keep the warning in development. The rollout then fails. Update the "Frame Probe" section. Effort: Small.
  - **C.** Keep serving, and report the missing probe on `/_health` so that readiness fails. This changes the health contract, which today proves only process readiness. Effort: Medium.
- **Left out:** Compiling the probe into the server binary makes `cargo build` depend on the npm build.
- **Wider fix:** B. A deployed server can then never serve uploaded probes.
- **Previous examples:** None found.
- **Recommendation:** B. A deploy fails loudly, and local development keeps working without a build.
- **Action:** ask the user, because the option adds a new startup failure.
