import type { NavigationState } from "../../../parts/navigation_states.js";
import { CANVAS_PAGES as C } from "../../parts/destinations.js";

import { LAYERS_PAGES as L, type LayersDestination } from "./destinations.js";

/** Welcome's Browse and Changes tabs from a state of Inspect. */
const tabs = { browseTab: C.overview, changesTab: C.changesCurrent } as const;

/**
 * The authored transitions of the Layers artboards.
 * `../../parts/navigation_states.ts` spreads them into the family's states.
 * Each keeps the catalogue's Changes filter link and Welcome's other tabs.
 * The tree at its default depth fits Welcome's frames, so Fit keeps it. A
 * selection keeps the canvas zoomed onto its frame, and no artboard shows
 * another zoom with it, so the zoom controls are pictures there. A phone's
 * pill above the dock opens the Inspect sheet of the selected element, and
 * that sheet closes onto it; the Inspect sheet of the selected secondary
 * Action closes onto that selection. No artboard shows the other sheets
 * closed, so their close controls are pictures.
 */
export const LAYERS_NAVIGATION_STATES = {
  [L.layersDefault]: {
    changes: C.catalogue,
    canvas: { fit: L.layersDefault, ...tabs },
  },
  [L.layersElement]: {
    changes: C.catalogue,
    canvas: { panelSheet: L.layersHover, ...tabs },
  },
  [L.layersHover]: {
    changes: C.catalogue,
    canvas: { close: L.layersElement, ...tabs },
  },
  [L.layersSlot]: { changes: C.catalogue, canvas: tabs },
  [L.layersComponents]: { changes: C.catalogue, canvas: tabs },
  [L.layersSheet]: {
    changes: C.catalogue,
    canvas: { close: C.selectionSecondary, ...tabs },
  },
} satisfies Record<LayersDestination, NavigationState>;
