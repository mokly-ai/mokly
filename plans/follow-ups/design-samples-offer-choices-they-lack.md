# Design samples offer choices that they lack

- **Severity:** Low. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-11, from branch `calummoore/agents-panel-m13-agents-panel-aae3`, the wider fix G of review finding 2987 of round 7, part 5 of the agents panel work (Milestone 66), with the new problems that its check found.
- **Location:**
  - `docs/design/specs/library/panels/panel-tabs.tsx` (about lines 76-79): one Selected tab control for every sample of the strip, whose choices include Agent and Review, also for the Changed entry, Unchanged entry and Document samples, and Changes and Inspect for samples without them (the last also on `origin/main`).
  - `docs/design/specs/library/panels/phone-dock.tsx:81`: the Host choice draws an empty dock control in the Browse, Inspect and Nothing selected samples.
  - `packages/mokly/src/authoring/types.ts:84`: `ComponentVariantInput` has no `controls` field; `crates/mokly-catalogue/src/variants.rs` and `prepare_entry.rs` read the variant fields.
  - `docs/protocol/mokly-component-controls.md` and `docs/protocol/mokly-design-component-library-canvas.md`.
- **Reason:** Only a local edit in Serve shows it, and the fix adds a field to the public authoring API, which changes a requirement.

- **Terms:**
  - **Serve:** Mokly's local catalogue server, where a reader can try edits of a design sample's controls.
  - **Control:** an editable prop of a design library entry, such as the strip's Selected tab.
- **Background:** A design library entry declares one set of controls for all its saved samples, and each sample can draw another list of tabs.
- **Problem:** A control offers choices that some samples do not draw. A choice of a missing tab draws a strip with no selected tab, or an empty dock control.
- **Screenshot:** In Serve, after the Selected tab choice of a tab that a sample lacks, the box marks the strip with no selected tab.
- **Impact if no action:** A reader who tries such a choice sees a broken sample, which no product state draws.
- **Root question:** How does each editable sample offer only the choices that it draws?
- **Options:**
  - **A.** Change nothing. The saved samples draw right. Effort: Small.
  - **B.** Give each set of samples with its own tab list its own library entry, with choices from its own list. Effort: Medium.
  - **G.** Let an authored component variant declare its own `controls`, and build each sample from one helper that offers only the sample's own tabs. It adds a field to the public authoring API, with the catalogue's field check, the guide, `mokly-component-controls.md`, and tests in TypeScript and Rust. Effort: Large.
- **Left out:** A drawing that falls back to Inspect or Browse for a missing tab, because the control still offers it. A selected tab named by position, because a short sample lacks some positions.
- **Wider fix:** G. Each sample's choices come from the list that it draws, also when a list changes or a sample is added.
- **Previous examples:** `plans/follow-ups/select-option-builder.md` records select controls that offer unusable choices.
- **Related:** `plans/follow-ups/component-variants-copy-family-controls.md`, same code: under G, it must keep the variant's own controls as a new source.
- **Recommendation:** G. One authoring field makes every offered choice draw in its sample.
- **Action:** decide after merge, because G changes the public authoring API, and A keeps it.
