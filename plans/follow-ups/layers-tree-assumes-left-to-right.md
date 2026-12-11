# The Layers tree assumes a left-to-right page

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-11, from branch `calummoore/agents-panel-m13-agents-panel-aae3`, a problem outside the scope that the check of review finding 2985 of round 7 found.
- **Location:**
  - `packages/ui/src/layers-tree/layer-row.tsx:31`: each row indents with a physical `paddingLeft`.
  - `packages/ui/src/layers-tree/layers-scroll.ts:58`: the tree's sideways reveal clamps the offset at zero.
  - The shell's styles under `packages/ui/src` set physical sides in about 105 declarations and logical sides in about 7.
- **Reason:** No right-to-left host embeds the viewer yet, and a fix needs a choice of the shell's direction.

- **Terms:**
  - **Layers tree:** the tree of a component's layers at the top of Inspect.
- **Background:** An embedded viewer inherits the host page's text direction. In a right-to-left scroll region, the horizontal offset runs from zero toward negative values.
- **Problem:** In a right-to-left host, the tree indents from the wrong side, and its sideways reveal cannot move the tree left.
- **Screenshot:** In a right-to-left host, the box marks a deep row whose name the reveal leaves clipped.
- **Impact if no action:** A right-to-left host shows a tree whose indents and reveal do not fit its direction.
- **Root question:** Which direction does the shell's chrome take on a right-to-left host page?
- **Options:**
  - **A.** Make the tree independent of the direction: logical padding, and a reveal from box distances, as the comparison regions do. Effort: Medium.
  - **B.** Give the whole Browse shell one direction at its root, left to right, with each host slot back on the host page's direction and `dir="auto"` on author text. Effort: Medium.
- **Left out:** A mirrored stylesheet alone, because the reveal still clamps at zero.
- **Wider fix:** B. One rule for the shell's direction serves every part.
- **Previous examples:** The comparison regions already reveal in both directions (`tests/browser/comparison_regions_keys.spec.ts:70`).
- **Related:** `plans/follow-ups/panel-strip-reveal-misses-cases.md`, same class: the strip's reveal in a right-to-left host.
- **Recommendation:** B. It settles the shell's direction once, for the tree, the strip and every later part.
- **Action:** decide after merge, because B sets a direction rule for the whole shell that no page states, and A keeps the host's direction.
