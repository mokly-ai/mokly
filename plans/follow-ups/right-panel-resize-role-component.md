# The two panel separators keep two copies of their grip

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Wider fix.
- **Added:** 2026-12-11, from the branch `calummoore/resizer-right-panel-ab6b`, review round 1, finding 5 (wider fixes C and E).
- **Location:** `packages/ui/src/catalogue-navigation/catalogue-navigation.css` (`.mbk-nav-resize`), `packages/ui/src/floating-panel/floating-panel.css` (`.mbk-panel-resize`), `packages/ui/src/floating-panel/floating-panel.tsx` (`resize`).
- **Reason:** The change reaches the catalogue's styles and checks on `origin/main`.

- **Background:** Both separators draw through `PanelResize`, but each keeps its own grip, hover, focus, and forced-colours rules. `FloatingPanel` ignores `resize` on a left panel.
- **Problem:** The two grips can drift apart, and the side-specific parts of the right panel's resize live in a generic component.
- **Task:** Share the grip styles, and consider a right-panel component in `@mokly/ui` that owns the separator, the width property, and its name, as `FloatingCatalogue` owns the catalogue.
