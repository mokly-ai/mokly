import type { DesignDestination } from "../../parts/destinations.js";
import { NAVIGATION_STATES } from "../../parts/navigation_states.js";

import type { CanvasTransitions } from "./navigation_states.js";
import type { PanelTab } from "./panel.js";

/** The link of a tab strip that opens each tab. */
const TAB_LINKS = {
  browse: "browseTab",
  inspect: "inspectTab",
} as const satisfies Record<PanelTab, keyof CanvasTransitions>;

/**
 * The artboard that a catalogue row, or a step of the change stepper, opens
 * while the right panel shows a tab: the link that the tab strip of the
 * entry's own destination draws for that tab, so the row keeps the tab where
 * its entry has an artboard on it; else the destination itself, which shows
 * Browse, and whose strip draws no link of its own for the tab that it
 * shows.
 */
export function rowTarget(
  destination: DesignDestination,
  tab: PanelTab,
): DesignDestination {
  return (
    NAVIGATION_STATES[destination]?.canvas?.[TAB_LINKS[tab]] ?? destination
  );
}
