import type { NavigationState } from "../../../parts/navigation_states.js";
import { OUTCOME_PAGES } from "../../outcomes/parts/destinations.js";
import { CANVAS_PAGES as C } from "../../parts/destinations.js";

import { ELEMENT_PAGES as E, type ElementDestination } from "./destinations.js";

/**
 * A Welcome state with a selection: the catalogue's Changes filter keeps
 * Welcome selected, the Browse tab opens the overview, and the Changes tab
 * opens Welcome's Changes in Current.
 */
const welcome = (
  canvas: NonNullable<NavigationState["canvas"]> = {},
): NavigationState => ({
  changes: C.catalogue,
  canvas: { ...canvas, browseTab: C.overview, changesTab: C.changesCurrent },
});

/**
 * The authored transitions of the element artboards.
 * `../../parts/navigation_states.ts` spreads them into the family's
 * states. While a selection holds the canvas at 100%, no artboard shows
 * another zoom with it, so the zoom controls and Fit are pictures. No
 * artboard shows an element with the panel sheet open and the same
 * selection, so the pill is a picture; and on a phone, an open sheet's close
 * is a picture where no artboard shows the selection with the sheet closed.
 * The hover states' sheets close onto the selection of the first Action and
 * of the Toolbar. Invoice's
 * Browse tab opens the moved Invoice on Browse, and its Changes tab opens
 * its moved outcome.
 */
export const ELEMENT_NAVIGATION_STATES = {
  [E.elementSelected]: welcome(),
  [E.elementHover]: welcome({ close: C.selectionPrimary }),
  [E.elementHoverNested]: welcome({ close: C.selectionToolbar }),
  [E.elementOutside]: welcome(),
  [E.elementOutsideInvoice]: {
    canvas: {
      browseTab: OUTCOME_PAGES.movedInspect,
      changesTab: OUTCOME_PAGES.moved,
    },
  },
  [E.elementPath]: welcome(),
  [E.elementPathActions]: welcome(),
  [E.elementUnavailable]: welcome(),
} satisfies Record<ElementDestination, NavigationState>;
