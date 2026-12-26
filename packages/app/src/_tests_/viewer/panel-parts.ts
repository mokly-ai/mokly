/**
 * The helpers of the viewer's right panel and dock for the browser specs of
 * the hosted viewer, which reach public test helpers only through this
 * package. The helpers stay under the MIT `tests/`, whose specs use them too,
 * because MIT code never depends on this AGPL package.
 */

export {
  closeOpenSheet,
  openCatalogueSheet,
  openPanelTab,
  openUsage,
  revealInPanel,
} from "../../../../../tests/browser/panel_actions";
export {
  browseTab,
  changesSection,
  dockButton,
  framesToggle,
  variantRow,
} from "../../../../../tests/browser/panel_parts";
