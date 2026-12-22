/**
 * The Search artboards of the Canvas viewer family: the search field, the
 * catalogue after the search closes, and the tag picker with its filters. `../../parts/destinations.ts` spreads them into
 * `CANVAS_PAGES`, so Canvas links reach them.
 */
export const SEARCH_PAGES = {
  searchField: "app/viewer/search/field",
  searchClosed: "app/viewer/search/field/closed",
  searchQuery: "app/viewer/search/field/query",
  tagPicker: "app/viewer/search/tags",
  tagForms: "app/viewer/search/tags/forms",
  tagFormsPicker: "app/viewer/search/tags/forms-picker",
  tagOnboarding: "app/viewer/search/tags/onboarding",
  tagOnboardingPicker: "app/viewer/search/tags/onboarding-picker",
} as const;

export type SearchDestination =
  (typeof SEARCH_PAGES)[keyof typeof SEARCH_PAGES];
