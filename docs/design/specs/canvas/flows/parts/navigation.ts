import type { NavigationState } from "../../../parts/navigation_states.js";

import { FLOW_PAGES as F, type FlowDestination } from "./destinations.js";

/**
 * The authored transitions of the Use case artboards.
 * `../../parts/navigation_states.ts` spreads them into the family's states.
 * Each Fit refits the artboard's own section. On a phone, the dock's Browse
 * opens the panel sheet, whose Frames filter still shows Mobile and Light,
 * and the sheet's close returns to the use case. No artboard shows the use
 * case zoomed, or with the sheet open on Dark, on every view, or on the
 * second step, so those controls are pictures. The Frames filter and the frame picker work
 * in place. While the route's details load, Fit refits the tour's section;
 * after their load failed, the canvas holds no section to fit. No artboard
 * shows the sheet closed before the details arrive, so that control is a
 * picture.
 */
export const FLOW_NAVIGATION_STATES = {
  [F.useCase]: { canvas: { fit: F.useCase, panelSheet: F.useCaseMobile } },
  [F.useCaseMobile]: { canvas: { fit: F.useCaseMobile, close: F.useCase } },
  [F.useCaseDark]: { canvas: { fit: F.useCaseDark } },
  [F.useCaseEveryView]: { canvas: { fit: F.useCaseEveryView } },
  [F.useCaseSecondStep]: { canvas: { fit: F.useCaseSecondStep } },
  [F.useCaseLoading]: { canvas: { fit: F.useCaseLoading } },
  [F.useCaseFailed]: {},
} satisfies Record<FlowDestination, NavigationState>;
