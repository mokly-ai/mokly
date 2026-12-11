import type { NavigationState } from "../../../parts/navigation_states.js";
import { CANVAS_PAGES as C } from "../../parts/destinations.js";

import { PRESENCE_PAGES as P } from "./destinations.js";

/**
 * Welcome in Inspect with other people on its canvas: the catalogue's
 * Changes filter opens the catalogue in Changes, the Browse tab opens the
 * overview, and the Changes tab opens Welcome's Changes in Current, as from
 * Welcome's other states in Inspect. No artboard shows the same people at
 * another zoom, on another tab, or with the phone's sheet closed, so the zoom
 * controls, Fit and the sheet's close are pictures, and the tabs leave the
 * people behind.
 */
const welcome = {
  changes: C.catalogue,
  canvas: { browseTab: C.overview, changesTab: C.changesCurrent },
} as const;

/**
 * The authored transitions of the Presence artboards.
 * `../../parts/navigation_states.ts` spreads them into the family's states.
 */
export const PRESENCE_NAVIGATION_STATES = {
  [P.presence]: welcome,
  [P.presenceBetween]: welcome,
  [P.presenceMany]: welcome,
} satisfies Record<string, NavigationState>;
