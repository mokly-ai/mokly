import type { NavigationState } from "../../../parts/navigation_states.js";
import { CANVAS_PAGES as C } from "../../parts/destinations.js";

import { KEY_PAGES as K, type KeyDestination } from "./destinations.js";

/**
 * Welcome as the overview shows it, under a hover: the zoom controls, the
 * tabs and the Keyboard shortcuts button open what they open from the
 * overview.
 */
const overview = {
  changes: C.catalogue,
  canvas: {
    zoomIn: C.zoomed,
    actualSize: C.zoomed,
    fit: C.overview,
    browseTab: C.overview,
    inspectTab: C.layersDefault,
    changesTab: C.changesCurrent,
    keys: K.keySheet,
  },
} as const;

/**
 * The key sheet stands over the overview, which takes no input while the
 * sheet is open, so only the sheet's Close opens an artboard: the overview.
 */
const sheet = { canvas: { close: C.overview } } as const;

/**
 * The authored transitions of the keyboard artboards.
 * `../../parts/navigation_states.ts` spreads them into the family's states.
 */
export const KEY_NAVIGATION_STATES = {
  [K.keySheet]: sheet,
  [K.keySheetOff]: sheet,
  [K.keyHints]: overview,
  [K.keyHintsZoomOut]: overview,
  [K.keyHintsActualSize]: overview,
  [K.keyHintsFit]: overview,
  [K.keyHintsBrowse]: overview,
  [K.keyHintsInspect]: overview,
  [K.keyHintsChanges]: overview,
  [K.keyHintsButton]: overview,
} satisfies Record<KeyDestination, NavigationState>;
