/**
 * The parts of the viewer's right panel for the browser specs of the hosted
 * viewer, which reach the public test helpers only through this package. The
 * helpers stay under the MIT `tests/`, whose specs use them too, because MIT
 * code never depends on this AGPL package. So a change that moves a part
 * keeps the specs of both.
 */

export { openUsage } from "../../../../../tests/browser/panel_actions";
export {
  browseTab,
  variantRow,
} from "../../../../../tests/browser/panel_parts";
