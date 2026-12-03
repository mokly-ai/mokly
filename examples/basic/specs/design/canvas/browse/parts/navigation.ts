import type { NavigationState } from "../../../parts/navigation_states.js";
import { CANVAS_PAGES as C } from "../../parts/destinations.js";

import { BROWSE_PAGES as B, type BrowseDestination } from "./destinations.js";

/**
 * Welcome on Browse at 100%, panned onto Mobile · Light: Fit returns to the
 * overview, Inspect opens Welcome's Layers tree at its default depth, and
 * Changes opens Welcome's Changes in Current. No artboard shows another
 * zoom of these states, so the zoom pill's `+` and `−` are pictures.
 */
const welcome: NavigationState = {
  changes: C.catalogue,
  canvas: {
    fit: C.overview,
    inspectTab: C.layersDefault,
    changesTab: C.changesCurrent,
  },
};

/**
 * The authored transitions of the Browse artboards.
 * `../../parts/navigation_states.ts` spreads them into the family's states.
 * A variant set fits at full size, so Fit keeps its state, and no artboard
 * shows Default's frame on Inspect, so that tab is a picture. A page shows
 * Browse alone. While a selection stays on Welcome, the canvas keeps its
 * zoom, so the zoom controls are pictures, and Inspect draws the selection
 * again. No artboard shows these states with the sheet opened or closed
 * again, so the dock's tab and the sheet's close are pictures.
 */
export const BROWSE_NAVIGATION_STATES = {
  [B.browseLink]: welcome,
  [B.browseHighlight]: welcome,
  [B.browseVariant]: { canvas: { fit: B.browseVariant } },
  [B.browsePage]: { canvas: { fit: B.browsePage } },
  [B.browseSelection]: {
    changes: C.catalogue,
    canvas: { inspectTab: C.selection, changesTab: C.changesCurrent },
  },
} satisfies Record<BrowseDestination, NavigationState>;
