/**
 * The Storybook stories artboards of the Canvas viewer family: a story that
 * could not render, on Browse, on Inspect, and on its Changes tab, and a
 * stories entry's link to the published Storybook, with the added story that
 * has none. `../../parts/destinations.ts` spreads them into `CANVAS_PAGES`,
 * so Canvas links reach them.
 */
export const STORY_PAGES = {
  storyFailed: "app/viewer/stories/failed",
  storyFailedInspect: "app/viewer/stories/failed/inspect",
  storyFailedChanges: "app/viewer/stories/failed/changes",
  storybookLink: "app/viewer/stories/storybook",
  storybookLinkInChanges: "app/viewer/stories/storybook/changes-filter",
  storyAdded: "app/viewer/stories/storybook/added",
} as const;

export type StoryDestination = (typeof STORY_PAGES)[keyof typeof STORY_PAGES];
