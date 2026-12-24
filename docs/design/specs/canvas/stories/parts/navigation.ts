import type { NavigationState } from "../../../parts/navigation_states.js";

import { STORY_PAGES as S, type StoryDestination } from "./destinations.js";

/** A variant set fits at full size, so Fit keeps its state, selection and all. */
const fitted = (
  fit: StoryDestination,
  canvas: NonNullable<NavigationState["canvas"]> = {},
) => ({ canvas: { ...canvas, fit } });

/**
 * The authored transitions of the Storybook stories artboards.
 * `../../parts/navigation_states.ts` spreads them into the family's states.
 * Each story state shows Browse, whose head holds the Story and Storybook
 * rows, the point of the state. The failed Expanded story moves between
 * Browse and Inspect, and its Changes section between Current and Side by
 * side. No artboard shows the Menu or the added Disabled story on Inspect,
 * so those Inspect tabs are pictures: no link needs them. A phone shows each
 * state in Current with its panel sheet open. No artboard shows that sheet
 * closed, and a link to the shown artboard would reopen it closed in a narrow
 * desktop window, so the sheet's close and the dock's current tab are
 * pictures.
 */
export const STORY_NAVIGATION_STATES = {
  [S.storyFailed]: fitted(S.storyFailed, {
    inspectTab: S.storyFailedInspect,
  }),
  [S.storyFailedInspect]: fitted(S.storyFailedInspect, {
    browseTab: S.storyFailed,
  }),
  [S.storyFailedSide]: fitted(S.storyFailedSide, {
    inspectTab: S.storyFailedInspect,
  }),
  [S.storybookLink]: {
    ...fitted(S.storybookLink),
    changes: S.storybookLinkInChanges,
  },
  [S.storybookLinkInChanges]: {
    ...fitted(S.storybookLinkInChanges),
    all: S.storybookLink,
  },
  [S.storyAdded]: fitted(S.storyAdded),
} satisfies Record<StoryDestination, NavigationState>;
