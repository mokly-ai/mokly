# A Changes request on an entry without Changes shows Browse

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-11, from branch `calummoore/agents-panel-m13-agents-panel-aae3`, review finding 2981 of round 7, part 5 of the agents panel work (Milestone 66), which its check removed as outside the scope.
- **Location:**
  - `packages/viewer/src/shell/host_tab.tsx` (`panelTabOf`), which passes `changes` through before the entry's tabs are known.
  - `packages/viewer/src/shell/right_panel.tsx` (`shownPanelTab`), which shows Browse when the entry does not offer the stored tab.
  - `docs/protocol/mokly-viewer-api.md:216` and `packages/viewer/docs/api/README.md:50`: "A value that names no tab of the panel shows Inspect, or the Browse tab for an entry without Inspect" (commit `1e1a6057a`).
  - `packages/viewer/tests/host_tab.test.tsx:72`: the fallback test, which uses an unknown id on an entry that offers Changes.
- **Reason:** The cloud app names only its Agent tab, so it never sends `changes`. The behaviour was on the base branch before Milestone 66.

- **Terms:**
  - **`panelTab`:** the prop through which a host names the right panel's tab.
- **Background:** The tabs that the right panel offers depend on the entry: Changes only for an entry with a comparison, and Inspect only for an entry that has instances.
- **Problem:** A host that names `changes` on an entry that offers Inspect but no Changes gets Browse, while the API page and the guide say Inspect.
- **Screenshot:** On the Action component with `panelTab="changes"`, the box marks the selected Browse tab beside the offered Inspect tab.
- **Impact if no action:** A host that keeps a Changes request across entries gets Browse's canvas clicks, against the published fallback.
- **Root question:** Which tab does a host-controlled viewer show when the entry lacks the requested tab?
- **Options:**
  - **A.** Apply the Inspect fallback when the host names Changes and the entry lacks it. Effort: Small.
  - **B.** State Browse as the fallback for an unavailable built-in tab, and Inspect for an unknown id. It keeps the code and gives hosts two rules. Effort: Small.
  - **C.** Resolve every host request against the tabs that the entry offers, with Inspect and then Browse for an unavailable tab, and keep the viewer's own navigation rules. Test a Changes request on an entry without Changes. Effort: Medium.
- **Left out:** Always Inspect, because an entry without Inspect then has no fallback.
- **Wider fix:** C. One check of the offered tabs serves the built-in and the host tabs.
- **Previous examples:** The existing fallback test covers only an unknown id.
- **Related:** None found.
- **Recommendation:** C. It keeps the published fallback for every request.
- **Action:** fix after merge, apply C, because no host sends this request today.
