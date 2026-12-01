import type { NavigationState } from "../../../parts/navigation_states.js";
import { OUTCOME_PAGES } from "../../outcomes/parts/destinations.js";
import { CANVAS_PAGES as C } from "../../parts/destinations.js";

import { ELEMENT_PAGES as E, type ElementDestination } from "./destinations.js";

/**
 * A Welcome state with a selection: the catalogue's Changes filter keeps
 * Welcome selected, and the Changes tab opens Welcome's Changes in Current.
 */
const welcome = (
  canvas: NonNullable<NavigationState["canvas"]> = {},
): NavigationState => ({
  changes: C.catalogue,
  canvas: { ...canvas, changesTab: C.changesCurrent },
});

/**
 * The authored transitions of the element artboards.
 * `../../parts/navigation_states.ts` spreads them into the family's
 * states. While a selection holds the canvas at 100%, no artboard shows
 * another zoom with it, so the zoom controls and Fit are pictures. No
 * artboard shows an element with the panel sheet open and the same
 * selection, so the pill is a picture; and on a phone, an open sheet's close
 * is a picture where no artboard shows the selection with the sheet closed.
 * The hover state's sheet closes onto the Toolbar's selection. Invoice's
 * Changes tab opens its moved outcome.
 */
export const ELEMENT_NAVIGATION_STATES = {
  [E.elementSelected]: welcome(),
  [E.elementHover]: welcome({ close: C.selectionToolbar }),
  [E.elementOutside]: welcome(),
  [E.elementOutsideInvoice]: { canvas: { changesTab: OUTCOME_PAGES.moved } },
  [E.elementPath]: welcome(),
  [E.elementPathActions]: welcome(),
  [E.elementUnavailable]: welcome(),
} satisfies Record<ElementDestination, NavigationState>;
