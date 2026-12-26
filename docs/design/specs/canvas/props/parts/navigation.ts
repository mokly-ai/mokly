import type { NavigationState } from "../../../parts/navigation_states.js";
import { CANVAS_PAGES as C } from "../../parts/destinations.js";
import { CHOSEN_PAIRS, browseOf, inspectOf } from "../../parts/tab_pairs.js";

import { PROPS_PAGES as P, type PropsDestination } from "./destinations.js";

/**
 * A state of the Action's variant set with a variant chosen, on one tab:
 * the set fits at full size, so Fit keeps the state, and the other tab
 * opens the chosen variant's artboard on that tab, which the pair of the
 * variant and its build names. No artboard shows these states with the
 * panel sheet closed, so the sheet's close is a picture, as on the variant
 * set's own chosen variant.
 */
const fitted = (
  fit: PropsDestination,
  tab: ReturnType<typeof browseOf> | ReturnType<typeof inspectOf>,
) => ({ canvas: { ...tab, fit } });

const { published, serve } = CHOSEN_PAIRS;

/**
 * The authored transitions of the Props and controls artboards.
 * `../../parts/navigation_states.ts` spreads them into the family's states.
 * A static build's chosen variant opens the same variant of a static build
 * on its other tab, so its links never reach an editable form. Details, the
 * screen without props, opens its Browse and Changes tabs, and
 * its panel sheet closes onto Details' Inspect with the sheet closed. While the
 * route's details load, Fit refits the set; after their load failed, the
 * canvas holds no section, so it has no Fit. No artboard shows the set on
 * Browse in those states, so its Browse tab is a picture.
 */
export const PROPS_NAVIGATION_STATES = {
  [P.propsEditing]: fitted(P.propsEditing, browseOf(serve.default)),
  [P.propsEdited]: fitted(P.propsEdited, browseOf(serve.default)),
  [P.propsUnset]: fitted(P.propsUnset, browseOf(serve.default)),
  [P.propsReset]: fitted(P.propsReset, browseOf(serve.default)),
  [P.propsPending]: fitted(P.propsPending, browseOf(serve.default)),
  [P.propsInvalid]: fitted(P.propsInvalid, browseOf(serve.default)),
  [P.propsInvalidTogether]: fitted(
    P.propsInvalidTogether,
    browseOf(serve.default),
  ),
  [P.propsError]: fitted(P.propsError, browseOf(serve.default)),
  [P.propsLaterEdit]: fitted(P.propsLaterEdit, browseOf(serve.default)),
  [P.propsLaterPending]: fitted(P.propsLaterPending, browseOf(serve.default)),
  [P.propsExpired]: fitted(P.propsExpired, browseOf(serve.default)),
  [P.propsPreparing]: fitted(P.propsPreparing, browseOf(serve.default)),
  [P.propsPreparingFailed]: fitted(
    P.propsPreparingFailed,
    browseOf(serve.default),
  ),
  [P.propsPublished]: fitted(P.propsPublished, browseOf(published.default)),
  [P.propsPublishedDisabled]: fitted(
    P.propsPublishedDisabled,
    browseOf(published.disabled),
  ),
  [P.propsPublishedBrowse]: fitted(
    P.propsPublishedBrowse,
    inspectOf(published.default),
  ),
  [P.propsPublishedDisabledBrowse]: fitted(
    P.propsPublishedDisabledBrowse,
    inspectOf(published.disabled),
  ),
  [P.propsNoProps]: {
    canvas: {
      browseTab: C.added,
      changesTab: C.addedChanges,
      fit: P.propsNoProps,
    },
  },
  [P.propsLoading]: { canvas: { fit: P.propsLoading } },
  [P.propsLoadingFailed]: {},
} satisfies Record<PropsDestination, NavigationState>;
