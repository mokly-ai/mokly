# Design catalogue repeats the package palette

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Post-merge task.
- **Added:** 2026-10-31, from the branch `calummoore/mokly-ui-layout-theme`, an unchecked post-merge task of the shell views plan, which its last pull request deletes.
- **Location:** `docs/design/design.css`, the `:root`,
  `[data-mbk-light-only]`, and `[data-mbk-appearance]` palette blocks, about 105
  token declarations; `packages/ui/src/theme/theme.css`, the shipped palette.
- **Reason:** The shell views change kept the shipped palette and left removal of the design-only duplicate declarations for work after the merge.

- **Terms:**
  - **Design catalogue:** the static mockups of the Browse shell under
    `docs/design/specs`, with their stylesheets
    `docs/design/design*.css`.
  - **Package theme:** `packages/ui/src/theme/theme.css`, which declares the
    shell's tokens and its Light and Dark palette on the shell root class
    `mbk` and the stub document class `mbk-document`.
- **Background:**
  - Since 2026-10-31, `docs/design/design.css` imports the package theme
    and the reset stylesheet first, and each artboard root carries the `mbk`
    class and `data-mokly-theme`, so the package components on an artboard
    draw in the shipped palette.
  - `design.css` still declares the same `--chrome-*`, `--mbk-*`, and
    `--mokly-*` tokens again on `:root` and on its own appearance marks, for
    the artboards' own parts, such as the explorer's canvases and captions.
  - `docs/protocol/mokly-viewer-palette.md` names the shipped palette.
- **Task:** Let the design catalogue's own parts read the package theme in
  place of the repeated palette: give each artboard part a root that the
  theme reads, or move each design-only token into a small design sheet.
  Then delete the repeated declarations from `design.css`.
- **Impact if no action:** A palette change in the package must also change
  `design.css`, or the artboards' own parts drift from the shipped colours.
- **Needs:** Nothing.
- **Done when:** `docs/design/design.css` declares no token that the
  package theme declares.

- **Related:** `plans/follow-ups/design-copies-of-package-parts.md`: the same cause. The design catalogue repeats package code, there the parts of Inspect and Canvas, here the palette.
