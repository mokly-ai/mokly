import { reasonEvidence } from "../../../parts/reason_sentences.js";
import {
  EntryChanges,
  EntryModes,
  WorkspaceDetails,
  setChips,
} from "../../parts/changes.js";

import { MENU_STORIES, storyMarked, type MenuStory } from "./branch.js";
import { STORY_PAGES as S } from "./destinations.js";
import { expandedFrames } from "./sketches.js";

/** The frame of Expanded that its comparison compares on a desktop. */
export const EXPANDED_FRAME = "expanded-light";

/** The comparison that Browse shows of the failed Expanded story. */
export interface ExpandedComparison {
  /** The outcome line of each of Expanded's compared frames. */
  outcomes: readonly string[];
}

/** The sentence of a component's page whose own render is unmodified. */
const NO_CHANGES = "No changes to this component.";

/** The modes of the failed Expanded story that an artboard shows. */
const EXPANDED_MODES = {
  current: S.storyFailed,
  "side-by-side": S.storyFailedSide,
} as const;

/** The artboard that shows a story in Current, in the shown filter. */
const CURRENT_PAGES = {
  menu: undefined,
  expanded: S.storyFailed,
  disabled: S.storyAdded,
} as const;

/** The reason that the comparison details of a listed story read. */
function storyReasons(story: MenuStory) {
  return reasonEvidence([
    story.slug === MENU_STORIES.disabled.slug ? "added" : "material",
  ]);
}

/**
 * The Changes section of a story's page. Every page shows the Menu's variant
 * set, whose changed Expanded row compares, so each page offers the compare
 * modes: also the unmodified Menu's own page, whose comparison details say
 * that nothing changed. The error document is Expanded's new content, so
 * that story reads as an ordinary changed variant. In Side by side, a chip
 * names each of Expanded's frames. No artboard shows Expanded · Dark's pair,
 * or another comparison, so that chip and the other modes are pictures.
 */
export function StoryChanges({
  comparison,
  story,
}: {
  /** Side by side of the failed Expanded story; Current by default. */
  comparison?: ExpandedComparison | undefined;
  story: MenuStory;
}) {
  const current = CURRENT_PAGES[story.slug];
  const marked = storyMarked(story);
  return (
    <EntryChanges
      modes={
        <EntryModes
          mode={comparison === undefined ? "current" : "side-by-side"}
          destinations={
            story.slug === "expanded"
              ? EXPANDED_MODES
              : current === undefined
                ? {}
                : { current }
          }
          {...(comparison === undefined
            ? {}
            : {
                frame: EXPANDED_FRAME,
                frames: setChips(expandedFrames()),
                frameDestination: S.storyFailedSide,
              })}
        />
      }
      details={
        <WorkspaceDetails
          noChanges={marked ? undefined : NO_CHANGES}
          outcomes={comparison?.outcomes}
          reasons={marked ? storyReasons(story) : undefined}
          savedVariant={
            story.slug === "menu"
              ? undefined
              : {
                  savedPropsUnchanged: comparison !== undefined,
                  title: story.title,
                }
          }
        />
      }
    />
  );
}
