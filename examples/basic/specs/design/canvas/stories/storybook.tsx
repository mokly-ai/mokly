import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import {
  explorerMetadata,
  explorerState,
} from "../components/parts/metadata.js";
import { useChosenFrame } from "../parts/picked_frames.js";

import { StoryArtboard } from "./parts/artboard.js";
import {
  MENU_STORIES,
  STORY_KEYS,
  storyAll,
  storyChanges,
} from "./parts/branch.js";
import { MenuBrowse } from "./parts/browse.js";
import { STORY_PAGES as S } from "./parts/destinations.js";
import { menuSetFrames } from "./parts/sketches.js";

/**
 * The Menu's own page on Browse, which its first story, Collapsed, renders:
 * its variant set with no frame selected. Details name that story below the
 * stories file, and link the same story in the published Storybook.
 */
function MenuPage({
  changes = false,
  viewport,
}: {
  changes?: boolean;
  viewport: ArtboardViewport;
}) {
  const story = MENU_STORIES.menu;
  return (
    <StoryArtboard
      catalogue={changes ? storyChanges(STORY_KEYS.menu, "browse") : storyAll()}
      design={changes ? S.storybookLinkInChanges : S.storybookLink}
      frames={menuSetFrames()}
      panel={<MenuBrowse story={story} />}
      story={story}
      tab="browse"
      viewport={viewport}
    />
  );
}

/**
 * The added Disabled story on Browse, opened from the Changes filter, with
 * its Light frame selected, and on a phone its frame of the appearance's
 * scheme alone. Details name the story, with no Storybook link. On a phone,
 * both states open the panel sheet.
 */
function AddedStory({ viewport }: { viewport: ArtboardViewport }) {
  const frames = menuSetFrames();
  const story = MENU_STORIES.disabled;
  const frame = useChosenFrame(frames, story.slug, viewport);
  return (
    <StoryArtboard
      catalogue={storyChanges(STORY_KEYS.disabled, "browse")}
      design={S.storyAdded}
      frame={frame}
      frames={frames}
      panel={<MenuBrowse story={story} />}
      story={story}
      tab="browse"
      viewport={viewport}
    />
  );
}

export const canvasStorybookLinkScreen = defineScreen({
  ...explorerMetadata,
  relatedDocs: [
    ...explorerMetadata.relatedDocs,
    "docs/protocol/mokly-storybook.md",
  ],
  description:
    "The Menu's own page, which its first story, Collapsed, renders. Details name that story directly below the stories file. The configuration gives the URL of the published Storybook, so the next row links the same story there. The link opens in a new tab, and its icon and its screen-reader label say so.",
  ...artboardStates(
    {
      state: "page",
      title: "Link to Storybook",
      desktop: <MenuPage viewport="desktop" />,
      mobile: <MenuPage viewport="mobile" />,
    },
    [
      explorerState(
        "changes-filter",
        "Menu in Changes",
        "The Menu opens its own page in Changes. Its row carries the mark of its changed stories, which Browse lists under Variants.",
        (viewport) => <MenuPage changes viewport={viewport} />,
      ),
      explorerState(
        "added",
        "Added story",
        "Disabled, a story that this branch adds, on Browse from the Changes filter. The published Storybook does not hold it yet, so Details name the story without a Storybook link.",
        (viewport) => <AddedStory viewport={viewport} />,
      ),
    ],
  ),
  slug: "storybook",
  rationale:
    "Each story's page links its own story, from the story's Storybook id, and a new tab keeps the reader's place and prop edits. A link to a story that the branch adds would open a missing page, so an added entry has none. Without the URL, Details show no Storybook row.",
  title: "Link to Storybook",
});
