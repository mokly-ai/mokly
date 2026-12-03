import type { NavigationState } from "../../../parts/navigation_states.js";
import { CANVAS_PAGES as C } from "../../parts/destinations.js";

import { PROPS_PAGES as P, type PropsDestination } from "./destinations.js";

/**
 * A state of the Action's variant set with a variant chosen, on Inspect: the
 * set fits at full size, so Fit keeps the state, and Browse opens the set on
 * Browse with the same variant chosen, Default or Disabled. No artboard
 * shows these states with the panel sheet closed, so the sheet's close is a
 * picture, as on the variant set's own chosen variant.
 */
const fitted = (
  fit: PropsDestination,
  browseTab:
    | typeof C.componentSetDefault
    | typeof C.componentSetDisabled = C.componentSetDefault,
) => ({ canvas: { fit, browseTab } });

/**
 * The authored transitions of the Props and controls artboards.
 * `../../parts/navigation_states.ts` spreads them into the family's states.
 * Details, the screen without props, opens its Browse and Changes tabs, and
 * its panel sheet closes onto Details with the sheet closed. While the
 * route's details load or failed, the canvas holds no section, so it has no
 * Fit, and no artboard shows the set on Browse in that state, so its Browse
 * tab is a picture.
 */
export const PROPS_NAVIGATION_STATES = {
  [P.propsEditing]: fitted(P.propsEditing),
  [P.propsEdited]: fitted(P.propsEdited),
  [P.propsUnset]: fitted(P.propsUnset),
  [P.propsReset]: fitted(P.propsReset),
  [P.propsPending]: fitted(P.propsPending),
  [P.propsInvalid]: fitted(P.propsInvalid),
  [P.propsInvalidTogether]: fitted(P.propsInvalidTogether),
  [P.propsError]: fitted(P.propsError),
  [P.propsExpired]: fitted(P.propsExpired),
  [P.propsPreparing]: fitted(P.propsPreparing),
  [P.propsPreparingFailed]: fitted(P.propsPreparingFailed),
  [P.propsPublished]: fitted(P.propsPublished),
  [P.propsPublishedDisabled]: fitted(
    P.propsPublishedDisabled,
    C.componentSetDisabled,
  ),
  [P.propsNoProps]: {
    canvas: {
      browseTab: C.added,
      changesTab: C.addedChanges,
      fit: P.propsNoProps,
      close: C.added,
    },
  },
  [P.propsLoading]: {},
  [P.propsLoadingFailed]: {},
} satisfies Record<PropsDestination, NavigationState>;
