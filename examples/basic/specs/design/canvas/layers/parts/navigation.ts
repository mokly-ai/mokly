import type { NavigationState } from "../../../parts/navigation_states.js";
import { CANVAS_PAGES as C } from "../../parts/destinations.js";
import { HIGHLIGHT_PAIR, browseOf } from "../../parts/tab_pairs.js";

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
 * Action closes onto that selection. The sheet at the default depth closes
 * onto the same Inspect with the sheet closed, whose dock opens it again. No
 * artboard shows the other sheets closed, so their close controls are
 * pictures. With Highlight components on, Inspect and the highlighted Browse
 * open each other, and a nested Action's selection under the highlight
 * returns to that Browse, which keeps the selection without drawing it. That
 * selection's phone sheet closes onto the same selection with the sheet
 * closed, whose pill and dock open the sheet again. No artboard shows them
 * at another zoom, so the zoom controls are pictures.
 * While the element details load with nothing selected, Fit keeps that
 * state. No artboard shows either loading state with the phone's sheet
 * closed, so its close control is a picture there.
 */
export const LAYERS_NAVIGATION_STATES = {
  [L.layersDefault]: {
    changes: C.catalogue,
    canvas: { fit: L.layersDefault, close: L.layersDefaultClosed, ...tabs },
  },
  [L.layersDefaultClosed]: {
    changes: C.catalogue,
    canvas: {
      fit: L.layersDefaultClosed,
      panelSheet: L.layersDefault,
      ...tabs,
    },
  },
  [L.layersHighlight]: {
    changes: C.catalogue,
    canvas: { ...browseOf(HIGHLIGHT_PAIR), changesTab: C.changesCurrent },
  },
  [L.layersNested]: {
    changes: C.catalogue,
    canvas: {
      ...browseOf(HIGHLIGHT_PAIR),
      changesTab: C.changesCurrent,
      close: L.layersNestedClosed,
    },
  },
  [L.layersNestedClosed]: {
    changes: C.catalogue,
    canvas: {
      ...browseOf(HIGHLIGHT_PAIR),
      changesTab: C.changesCurrent,
      panelSheet: L.layersNested,
    },
  },
  [L.layersLoading]: {
    changes: C.catalogue,
    canvas: { fit: L.layersLoading, ...tabs },
  },
  [L.layersLoadingSelected]: { changes: C.catalogue, canvas: tabs },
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
