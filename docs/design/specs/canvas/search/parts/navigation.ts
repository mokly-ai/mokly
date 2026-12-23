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

/**
 * An open search, whose toggle and Close search open the catalogue with the
 * search closed and no query. Fit refits the stage with the picker closed.
 */
function open(
  fit: SearchDestination,
  tagState?: NavigationState["tags"],
): NavigationState {
  return {
    search: S.searchClosed,
    ...(tagState === undefined ? {} : { tags: tagState }),
    canvas: { fit },
  };
}

/**
 * The authored transitions of the Search artboards.
 * `../../parts/navigation_states.ts` spreads them into the family's states.
 * The Changes filter, the Inspect and Changes tabs, Zoom in, and the close of
 * the phone's catalogue sheet keep the search open, which no artboard shows, so
 * they are pictures. The tag
 * controls of the query `welcome` keep that query, which no artboard shows
 * with a tag or the picker, so they are pictures too. Each catalogue row
 * opens its entry's artboard. The closed search moves as the overview does,
 * with the catalogue sheet open on a phone.
 */
export const SEARCH_NAVIGATION_STATES = {
  [S.searchField]: open(S.searchField, tags(null, false)),
  [S.searchQuery]: open(S.searchQuery),
  [S.searchClosed]: {
    changes: C.catalogue,
    search: S.searchField,
    tags: tags(null, false),
    canvas: {
      zoomIn: C.zoomed,
      fit: S.searchClosed,
      inspectTab: C.layersDefault,
      changesTab: C.changesCurrent,
      close: C.overview,
    },
  },
  [S.tagPicker]: open(S.searchField, tags(null, true)),
  [S.tagForms]: open(S.tagForms, tags("forms", false)),
  [S.tagFormsPicker]: open(S.tagForms, tags("forms", true)),
  [S.tagOnboarding]: open(S.tagOnboarding, tags("onboarding", false)),
  [S.tagOnboardingPicker]: open(S.tagOnboarding, tags("onboarding", true)),
} satisfies Record<SearchDestination, NavigationState>;
