import type { FloatingPanelSheet } from "@mokly/ui/floating-panel";

import { staticNoop } from "../../../components/static-controls";

import type { AgentAccess, ThreadsView } from "./published-viewer-types";
import { ThreadsPanel } from "./threads-panel";

/**
 * The viewer's left panel: the threads over the catalogue, and the sheet
 * that holds both on a phone.
 */

/**
 * The catalogue's sheet of the compact layout, which every drawing leaves
 * closed: a phone shows the canvas with its dock, and a wide canvas shows the
 * floating catalogue whatever its sheet's state is.
 */
export const closedCatalogue: FloatingPanelSheet = {
  expanded: false,
  onClose: staticNoop,
  onExpandedChange: staticNoop,
  open: false,
};

/** The same sheet open, with the threads above the catalogue. */
export const openCatalogue: FloatingPanelSheet = {
  ...closedCatalogue,
  open: true,
};

/** The Threads panel of the shown reference, with its thread current. */
export function threadsOf(reference: string, access: AgentAccess): ThreadsView {
  return {
    panel: <ThreadsPanel reference={reference} write={access === "start"} />,
  };
}
