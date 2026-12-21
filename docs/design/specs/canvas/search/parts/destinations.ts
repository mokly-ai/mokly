/**
 * The Search artboards: the tag picker and its filters of the Canvas viewer family. `../../parts/destinations.ts`
 * spreads them into `CANVAS_PAGES`, so Canvas links reach them.
 */
export const SEARCH_PAGES = {
  tagPicker: "app/viewer/search/tags",
  tagForms: "app/viewer/search/tags/forms",
  tagFormsPicker: "app/viewer/search/tags/forms-picker",
  tagOnboarding: "app/viewer/search/tags/onboarding",
  tagOnboardingPicker: "app/viewer/search/tags/onboarding-picker",
} as const;

export type SearchDestination =
  (typeof SEARCH_PAGES)[keyof typeof SEARCH_PAGES];
