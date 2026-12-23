import type { NavigationState } from "../../../parts/navigation_states.js";
import { CANVAS_PAGES as C } from "../../parts/destinations.js";

import {
  INSTANCE_PAGES as P,
  type InstanceDestination,
} from "./destinations.js";

/** Welcome's tabs from a component on it, as from every selection on it. */
const tabs = {
  browseTab: C.browseSelection,
  inspectTab: C.layersDefault,
  changesTab: C.changesCurrent,
} as const;

/**
 * The authored transitions of the artboards that edit a component in place.
 * `../../parts/navigation_states.ts` spreads them into the family's states.
 * No artboard shows the edits with the sheet closed, so its close is a
 * picture there, and after a reset it closes onto the plain selection.
 */
export const INSTANCE_NAVIGATION_STATES = {
  [P.instanceEdited]: { changes: C.catalogue, canvas: tabs },
  [P.instancesEdited]: {
    changes: C.catalogue,
    canvas: { ...tabs, browseTab: C.overview },
  },
  [P.instanceReset]: {
    changes: C.catalogue,
    canvas: { ...tabs, close: C.selection },
  },
} satisfies Record<InstanceDestination, NavigationState>;
