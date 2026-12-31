import type { NavigationState } from "../../../parts/navigation_states.js";
import {
  CANVAS_PAGES as C,
  type CanvasDestination,
} from "../../parts/destinations.js";

import type { LoadingDestination } from "./destinations.js";

/**
 * A Changes filter that waits, failed, or found nothing: All stays
 * selectable and opens Welcome in All, and Fit refits the artboard's own
 * frames. No artboard shows these states zoomed or with the sheet closed, so
 * Zoom in and the sheet's close are pictures.
 */
const changesFilter = (fit: CanvasDestination): NavigationState => ({
  all: C.overview,
  canvas: { fit },
});

/**
 * Welcome's stage while its detail loads or after it failed: the Changes
 * filter keeps Welcome selected. While the detail loads, the canvas holds
 * Welcome's section, and Fit refits the artboard's own frames. After a
 * failure, the canvas holds no section, so it draws no zoom controls. No
 * artboard shows the stage zoomed, or the panel sheet closed, before the
 * entry's detail arrives, so those controls are pictures.
 */
const entryStage = (fit?: CanvasDestination): NavigationState => ({
  changes: C.catalogue,
  ...(fit === undefined ? {} : { canvas: { fit } }),
});

/**
 * The Action's stage while its detail loads or after it failed. As on the
 * Action's variant set, no artboard shows the Action in the Changes filter,
 * so the filter is a picture. While the detail loads, Fit refits the set;
 * after a failure, the canvas holds no section to fit.
 */
const componentStage = (fit?: CanvasDestination): NavigationState =>
  fit === undefined ? {} : { canvas: { fit } };

/**
 * The authored transitions of the Loading and recovery artboards.
 * `../../parts/navigation_states.ts` spreads them into the family's states.
 * A startup page holds its state's action alone. A catalogue without
 * comparison data has no filter, and the missing route selects nothing.
 */
export const LOADING_NAVIGATION_STATES = {
  [C.loadingCatalogue]: {},
  [C.loadingCatalogueFailed]: {},
  [C.loadingCatalogueVersion]: {},
  [C.loadingEntry]: entryStage(C.loadingEntry),
  [C.loadingEntrySwitch]: entryStage(C.loadingEntrySwitch),
  [C.loadingEntryFailed]: entryStage(),
  [C.loadingEntryComponent]: componentStage(C.loadingEntryComponent),
  [C.loadingEntryComponentFailed]: componentStage(),
  [C.loadingEntryLiveFailed]: entryStage(C.loadingEntryLiveFailed),
  [C.loadingChanges]: changesFilter(C.loadingChanges),
  [C.loadingChangesPreparing]: changesFilter(C.loadingChangesPreparing),
  [C.loadingChangesUnavailable]: changesFilter(C.loadingChangesUnavailable),
  [C.loadingChangesEmpty]: changesFilter(C.loadingChangesEmpty),
  [C.loadingChangesWithout]: { canvas: { fit: C.loadingChangesWithout } },
  [C.loadingMissing]: {},
} satisfies Record<LoadingDestination, NavigationState>;
