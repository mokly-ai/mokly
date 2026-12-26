import type { NavigationState } from "../../../parts/navigation_states.js";

import { FLOW_PAGES as F, type FlowDestination } from "./destinations.js";

/** The Changes tab of every Browse state opens the tour's Changes. */
const browse = (
  canvas: NonNullable<NavigationState["canvas"]>,
): NavigationState => ({ canvas: { ...canvas, changesTab: F.useCaseChanges } });

/**
 * The authored transitions of the Use case artboards.
 * `../../parts/navigation_states.ts` spreads them into the family's states.
 * Each Fit refits the artboard's own section. The Changes tab of each
 * Browse state opens the tour's Changes tab, whose Browse tab returns to
 * the use case. On a phone, the dock's Browse opens the panel sheet at the
 * Frames filter, which still chooses Mobile and Light, and the sheet's close
 * returns to the use case. No artboard shows the use case zoomed, on Browse
 * in the Changes filter, on its Changes tab in All or with the Changes sheet
 * closed, or with the sheet open on Dark or on the second step, so those
 * controls are pictures. The Frames filter and the frame picker work in
 * place. While the route's details load, Fit refits the tour's section;
 * after their load failed, the canvas holds no section to fit. No artboard
 * shows the Changes tab, or the sheet closed, before the details arrive, so
 * those controls are pictures.
 */
export const FLOW_NAVIGATION_STATES = {
  [F.useCase]: browse({ fit: F.useCase, panelSheet: F.useCaseMobile }),
  [F.useCaseChanges]: {
    canvas: { browseTab: F.useCase, fit: F.useCaseChanges },
  },
  [F.useCaseMobile]: browse({ fit: F.useCaseMobile, close: F.useCase }),
  [F.useCaseDark]: browse({ fit: F.useCaseDark }),
  [F.useCaseSecondStep]: browse({ fit: F.useCaseSecondStep }),
  [F.useCaseLoading]: { canvas: { fit: F.useCaseLoading } },
  [F.useCaseFailed]: {},
} satisfies Record<FlowDestination, NavigationState>;
