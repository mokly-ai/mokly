import type { NavigationState } from "../../../parts/navigation_states.js";
import { CANVAS_PAGES as C } from "../../parts/destinations.js";

import { OUTCOME_PAGES as O, type OutcomeDestination } from "./destinations.js";

/** An artboard whose Fit refits its own frames, with its other transitions. */
const fitted = (
  fit: OutcomeDestination,
  canvas: NonNullable<NavigationState["canvas"]> = {},
): NavigationState => ({ canvas: { ...canvas, fit } });

/**
 * A removed screen of the canonical branch: the entry is not in All, so the
 * All filter opens the catalogue home.
 */
const canonical = (state: NavigationState): NavigationState => ({
  ...state,
  all: C.home,
});

/**
 * The authored transitions of the Change outcomes artboards that this family
 * adds beside the added entry. `../../parts/navigation_states.ts` spreads
 * them into the family's states. The moved Invoice's compare modes link
 * Overlay and Current. Its Inspect tab is a picture, because no artboard
 * shows its Inspect with nothing selected. Each Fit opens its own fitted
 * artboard, and a state that loads or failed holds no section, so it has no
 * Fit. No artboard shows Archive or Style notes loading again, so the Try
 * again of their failed state is a picture. No artboard zooms these entries,
 * so the zoom controls are pictures. On a phone, an open panel sheet's close
 * is a picture, because no artboard shows that entry with the sheet closed.
 * The removed document and variant branches are branches of their own, so
 * their All filter is a picture. The removed document's reading frame loads
 * apart from its detail, so its states with a pending detail hold a section,
 * and Fit refits it.
 */
export const OUTCOME_NAVIGATION_STATES = {
  [O.moved]: {
    canvas: { browseTab: O.movedCurrent, fit: O.moved },
  },
  [O.movedCurrent]: {
    canvas: { fit: O.movedCurrent, panelSheet: O.movedCurrent },
  },
  [O.removed]: canonical(fitted(O.removed)),
  [O.removedLong]: canonical(fitted(O.removedLong)),
  [O.removedLoading]: canonical({}),
  [O.removedUnavailable]: canonical({}),
  [O.removedNoView]: canonical(fitted(O.removedNoView)),
  [O.removedDocument]: fitted(O.removedDocument),
  [O.removedDocumentLong]: fitted(O.removedDocumentLong),
  [O.removedDocumentLoading]: {},
  [O.removedDocumentUnavailable]: {},
  [O.removedDocumentLightOnly]: fitted(O.removedDocumentLightOnly),
  [O.removedDocumentDetailLoading]: fitted(O.removedDocumentDetailLoading),
  [O.removedDocumentDetailUnavailable]: fitted(
    O.removedDocumentDetailUnavailable,
  ),
  [O.removedVariant]: fitted(O.removedVariant, {
    panelSheet: O.removedVariant,
  }),
  [O.removedVariantLoading]: {},
  [O.removedVariantUnavailable]: {},
} satisfies Record<OutcomeDestination, NavigationState>;
