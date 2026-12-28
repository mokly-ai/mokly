import { UsageList } from "../../../../../../packages/ui/src/usage-list/usage-list.js";
import { useDesignInstance } from "../../../library/composition.js";
import { externalLink } from "../../../library/controls/external-link.js";
import { MetaRow } from "../../../parts/metadata_row.js";
import { InspectFrames, InspectHead } from "../../parts/inspect.js";
import { SET_FILTER } from "../../parts/inspect_sets.js";
import { InspectVariants } from "../../parts/inspect_variants.js";

import {
  MENU,
  MENU_STORIES,
  linksStorybook,
  storyMarked,
  type MenuStory,
} from "./branch.js";
import { StoryChanges, type ExpandedComparison } from "./changes.js";
import { STORY_PAGES as S, type StoryDestination } from "./destinations.js";

/**
 * The link to the shown story in the published Storybook: the shared link
 * that leaves the catalogue. The product link opens the story's own address
 * in a new tab, so its icon and its screen-reader label say so. A design link
 * opens a design entry, so the artboard draws the link's form without an
 * address, which opens nothing and adds no keyboard stop.
 */
function StorybookLink() {
  return (
    <externalLink.Component
      moklyInstance={useDesignInstance("storybook-link")}
      label="Open in Storybook"
    />
  );
}

/**
 * The head of a Menu story's Browse: the Menu's description, the shown
 * entry's path and the stories file, then the Story row, which names the
 * story that the page renders, then the Storybook link, which the page of
 * an added story leaves out, because the published Storybook does not hold
 * that story yet. The stories file declares no tags.
 */
function StoryHead({ story }: { story: MenuStory }) {
  return (
    <InspectHead
      description={MENU.description}
      entry={story.entry}
      rows={
        <>
          <MetaRow name="story" label="Story">
            {story.story}
          </MetaRow>
          {linksStorybook(story) ? (
            <MetaRow name="storybook" label="Storybook">
              <StorybookLink />
            </MetaRow>
          ) : null}
        </>
      }
      source={MENU.source}
    />
  );
}

/**
 * Browse for the Menu's variant set: the shown story's head, its Changes
 * section in Current unless the artboard compares the story, the three
 * stories, and the six frames. A story in Variants opens its own page,
 * which selects its Light frame, and on a phone its frame of the
 * appearance's scheme, and Browse checks it. No artboard shows the Menu's
 * own row chosen, so it is a picture. A failed story's views render no
 * registered component, and the Menu renders none either, so Highlight
 * components is unavailable. The panel opens at its head, so the Story and
 * Storybook rows show beside the selected frame.
 */
export function MenuBrowse({
  comparison,
  story,
}: {
  /** Side by side of the failed Expanded story; Current by default. */
  comparison?: ExpandedComparison | undefined;
  story: MenuStory;
}) {
  const variant = (shown: MenuStory, to: StoryDestination) => ({
    changed: storyMarked(shown),
    label: shown.title,
    current: shown.slug === story.slug,
    to,
  });
  return (
    <>
      <StoryHead story={story} />
      <StoryChanges comparison={comparison} story={story} />
      <InspectVariants
        variants={[
          { label: MENU.title },
          variant(MENU_STORIES.expanded, S.storyFailed),
          variant(MENU_STORIES.disabled, S.storyAdded),
        ]}
      />
      <InspectFrames
        count={6}
        filter={{
          ...SET_FILTER,
          unavailable: comparison === undefined ? "empty" : "comparison",
        }}
      />
      <UsageList affected={[]} usedBy={[]} />
    </>
  );
}
