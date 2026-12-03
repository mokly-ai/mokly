# Host tab ID can shadow the built-in tabs

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Ask the user.
- **Added:** 2026-12-03, from finding 2 of the review of the branch
  `calummoore/extract-browse-inspect-panels-gpkr`.
- **Location:**
  - `packages/viewer/src/host/types.ts`, `ViewerHostTab.id` and
    `ViewerPanelTab`.
  - `packages/viewer/src/shell/host_tab.tsx`, `panelTabOf` and
    `panelTabValue`.
  - `docs/protocol/mokly-viewer-api.md`, the Host Tab section.
- **Reason:** The recommended option changes the public API that the
  protocol states.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Host tab:** the one tab that a host of `@mokly/viewer` adds to the
    right panel through `slots.hostTab`, with an `id`, a `label`, an `icon`
    and `content`.
  - **`panelTab`:** the prop that names the right panel's tab: `"inspect"`,
    `"changes"`, or the host tab's `id`.
- **Background:** The viewer reports the host tab as its `id` through
  `onPanelTabChange`, and a host passes it back through `panelTab`.
  `panelTabOf` reads `"inspect"` and `"changes"` first.
- **Problem:** A host tab with the `id` `"inspect"` or `"changes"` is
  accepted. A reader's choice of it reports that value, and the panel then
  shows the built-in tab, so a controlling host can never select its tab.
  The protocol states no rule for this collision.
- **Impact if no action:** A host that picks either ID cannot open its own
  tab until it renames the ID.
- **Root question:** How can a host unambiguously select the tab that the
  reader chose?
- **Options:**
  - **A.** Reserve the two IDs, document them, and warn at runtime when a
    host uses one. A warning needs a new `ViewerError` code or another
    report. Effort: Small.
  - **B.** Use the fixed value `"host"` for the one host tab, and drop the
    caller's `id`. `ViewerPanelTab` becomes `"inspect" | "changes" |
"host"`. Effort: Small.
  - **C.** A distinct value type for host tabs that carries the caller's
    ID. Effort: Medium.
  - **D.** Document that the two values always name the built-in tabs, with
    a unit test and no runtime check. Effort: Small.
  - **E.** A generic `ViewerHostTab` type that rejects the two IDs at compile
    time. It does not catch a plain `string` or JavaScript hosts. Effort:
    Small.
- **Left out:** Giving the host ID priority, because Inspect or Changes then
  cannot be selected.
- **Wider fix:** B. A fixed value removes the class of collision for the one
  host tab.
- **Previous examples:** `reserved-navigation-names-in-authored-html.md`.
- **Related:** `host-tab-cannot-open-the-phone-sheet.md` changes the same
  public API. Decide both together.
- **Recommendation:** B. The viewer takes one host tab, and no consumer on
  `main` uses the `id` yet, so the change is cheapest now.
- **Action:** ask the user, because B changes the public API that the
  protocol states.
