import type { DesignDestination } from "../../parts/destinations.js";
import { NAVIGATION_STATES } from "../../parts/navigation_states.js";

import type { CanvasTransitions } from "./navigation_states.js";
import type { PanelTab } from "./panel.js";

/** The link of a tab strip that opens each tab. */
const TAB_LINKS = {
  browse: "browseTab",
  inspect: "inspectTab",
  changes: "changesTab",
} as const satisfies Record<PanelTab, keyof CanvasTransitions>;

/**
 * The artboard that a catalogue row opens while the right panel shows a
 * tab: the link that the tab strip of the row's own destination draws for
 * that tab, so the row keeps the tab where its entry has an artboard on it;
 * else that strip's Browse link; else the destination itself. A row's own
 * destination shows Browse or Changes, and a strip draws no link of its own
 * for the tab that it shows, so only Inspect falls back to the strip's
 * Browse link.
 */
export function rowTarget(
  destination: DesignDestination,
  tab: PanelTab,
): DesignDestination {
  const strip = NAVIGATION_STATES[destination]?.canvas ?? {};
  const kept = strip[TAB_LINKS[tab]];
  if (kept !== undefined) return kept;
  return tab === "inspect" ? (strip.browseTab ?? destination) : destination;
}
