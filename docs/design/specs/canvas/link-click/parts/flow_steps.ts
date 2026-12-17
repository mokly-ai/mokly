import { CANVAS_PAGES as C } from "../../parts/destinations.js";

import { LINK_CLICK_PAGES as L } from "./destinations.js";

/** The first step of every flow: the pointer on Welcome's link to Details. */
const CLICK = { screenPath: C.browseLink, title: "Click the link" } as const;

/**
 * The steps that the flows of the folder share: the click alone, and the
 * click followed by Details' frames, which mount blank at the click and
 * then paint while the route details load.
 */
export const CLICK_STEPS = {
  click: CLICK,
  frames: [
    CLICK,
    { screenPath: L.linkClickScreen, title: "Frames mount" },
    { screenPath: L.linkClickScreenPainted, title: "Frames paint" },
  ],
} as const;
