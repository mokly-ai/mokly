import type { NavigationState } from "../../../parts/navigation_states.js";
import type { CanvasTransitions } from "../../parts/navigation_states.js";

import {
  LINK_CLICK_PAGES as L,
  type LinkClickDestination,
} from "./destinations.js";

/**
 * A state whose canvas holds a section: Fit refits its own frames, with the
 * state's other transitions.
 */
const fitted = (
  fit: LinkClickDestination,
  canvas: CanvasTransitions = {},
): NavigationState => ({ canvas: { ...canvas, fit } });

/**
 * The authored transitions of the After a link click artboards.
 * `../../parts/navigation_states.ts` spreads them into the family's states.
 * A state whose canvas holds a section has Fit, which opens the state
 * itself. A state whose stage holds the shipped card in place of the
 * section has no Fit. Inspect and Browse move between the painted frames
 * and their Inspect, both while the details load and after they failed
 * with the frames kept. No artboard shows Details' Changes tab before its
 * details arrive, the blank frames or the failure line on Inspect, a zoom
 * other than the fit, or these states with the phone's panel sheet open or
 * closed on the other side, so those controls are pictures. The catalogue's
 * Changes filter is a picture, as on Details' own Browse.
 */
export const LINK_CLICK_NAVIGATION_STATES = {
  [L.linkClickToday]: {},
  [L.linkClickScreen]: fitted(L.linkClickScreen),
  [L.linkClickScreenPainted]: fitted(L.linkClickScreenPainted, {
    inspectTab: L.linkClickScreenInspect,
  }),
  [L.linkClickScreenInspect]: fitted(L.linkClickScreenInspect, {
    browseTab: L.linkClickScreenPainted,
  }),
  [L.linkClickDocument]: fitted(L.linkClickDocument),
  [L.linkClickDocumentPainted]: fitted(L.linkClickDocumentPainted),
  [L.linkClickFailedKeep]: fitted(L.linkClickFailedKeep, {
    inspectTab: L.linkClickFailedKeepInspect,
  }),
  [L.linkClickFailedKeepInspect]: fitted(L.linkClickFailedKeepInspect, {
    browseTab: L.linkClickFailedKeep,
  }),
  [L.linkClickFailedReplace]: {},
  [L.linkClickFailedLine]: fitted(L.linkClickFailedLine),
} satisfies Record<LinkClickDestination, NavigationState>;
