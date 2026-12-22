import type { NavigationState } from "../../../parts/navigation_states.js";
import type { CatalogueTag } from "../../../parts/tags.js";
import { CANVAS_PAGES as C } from "../../parts/destinations.js";

import { SEARCH_PAGES as S, type SearchDestination } from "./destinations.js";
import { TAG_FILTERS } from "./tags.js";

/**
 * A search state of Welcome among the Canvas artboards: the picker's button
 * opens the same query with the picker toggled, and each tag chip, in the
 * picker and in Browse's Tags row, opens its filter with the picker closed,
 * or, for the entered tag, the empty search field.
 */
function tags(active: CatalogueTag | null, picker: boolean) {
  return { active, picker, artboards: TAG_FILTERS };
}

/** The stage and the tabs of Welcome while no query filters the catalogue. */
const unfiltered = {
  zoomIn: C.zoomed,
  fit: C.overview,
  inspectTab: C.layersDefault,
  changesTab: C.changesCurrent,
} as const;

/** A tag's filter, which Fit keeps with the picker closed. */
function filtered(
  tag: CatalogueTag,
  picker: boolean,
  fit: SearchDestination,
): NavigationState {
  return { search: C.overview, tags: tags(tag, picker), canvas: { fit } };
}

/**
 * The authored transitions of the Search artboards.
 * `../../parts/navigation_states.ts` spreads them into the family's states.
 * The search's toggle and Close search open the overview, whose search is
 * closed and has no query. With no query, a click outside the open picker
 * closes it, so each control opens what it opens on the overview. A filtered artboard keeps its query:
 * Fit refits it with the picker closed, and the Changes filter, the Inspect
 * and Changes tabs, and Zoom in keep the query too, which no artboard shows,
 * so they are pictures. Each catalogue row opens its entry's artboard.
 */
export const SEARCH_NAVIGATION_STATES = {
  [S.searchField]: {
    changes: C.catalogue,
    search: C.overview,
    tags: tags(null, false),
    canvas: { ...unfiltered, close: C.overview },
  },
  [S.searchQuery]: {
    search: C.overview,
    tags: tags(null, false),
    canvas: { fit: S.searchQuery },
  },
  [S.tagPicker]: {
    changes: C.catalogue,
    search: C.overview,
    tags: tags(null, true),
    canvas: unfiltered,
  },
  [S.tagForms]: filtered("forms", false, S.tagForms),
  [S.tagFormsPicker]: filtered("forms", true, S.tagForms),
  [S.tagOnboarding]: filtered("onboarding", false, S.tagOnboarding),
  [S.tagOnboardingPicker]: filtered("onboarding", true, S.tagOnboarding),
} satisfies Record<SearchDestination, NavigationState>;
