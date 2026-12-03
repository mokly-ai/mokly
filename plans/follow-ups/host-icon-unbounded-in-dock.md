# Host icon is unbounded in the dock

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from finding 30 of the review of the branch
  `calummoore/extract-browse-inspect-panels-gpkr`.
- **Location:** `packages/ui/src/canvas-dock/canvas-dock.tsx` (the host tab
  control and `DockPicture`) and `packages/ui/src/canvas-dock/canvas-dock.css`.
- **Reason:** The review that followed the third fix round found it, and
  the branch had used its fix rounds (Cal, item 27 C).

- **Source:** Review.
- **Category:** Product bug.
- **Background:** A host gives its tab an `icon` and a `label`. The compact
  dock draws both while the host tab is current. The fix of finding 5 bounded
  only the label.
- **Problem:** The icon keeps its own size, so a 200px SVG can overflow the
  control at 320px toward Fit. A labelled image also changes the control's
  accessible name, such as `Sparkles Agent` in place of `Agent`.
- **Impact if no action:** A host icon can hide the label or cover Fit, and a
  screen reader can name the dock control and the tab differently.
- **Root question:** How can the dock show a host icon while it keeps the tab's
  name and the nearby controls clear?
- **Options:**
  - **A.** Name the control from the label, and size `svg` and `img` with CSS.
    Effort: Small.
  - **B.** Put the icon in a fixed 19px decorative box that clips, with the
    secondary colour on the box, and name the control from the label, in the
    button and in `DockPicture`. Effort: Small.
  - **C.** `icon` becomes a render function that takes `{ size }`. Effort:
    Medium.
  - **D.** The dock draws no host icon. It reverses part of decision 30 C.
    Effort: Small.
- **Left out:** Each app sizes and labels its own icon, because one app that
  does not leaves the defect.
- **Wider fix:** B.
- **Previous examples:** Finding 5 of this branch, `d83fb7d01`.
- **Related:** `host-tab-ellipsis-untested.md`: one browser case can check
  both.
- **Recommendation:** B, and `docs/protocol/mokly-viewer-api.md` says that the
  dock draws `icon` as a decorative 19px glyph.
- **Action:** fix after merge, apply B, because the branch used its fix rounds.
