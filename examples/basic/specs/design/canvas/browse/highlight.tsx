import { defineScreen } from "@mokly/mokly";

import { artboards, type ArtboardViewport } from "../../parts/artboards.js";
import { WelcomeBrowse } from "../parts/inspect_welcome.js";
import { WELCOME_INSTANCES } from "../parts/instance_records.js";
import { welcomeHighlighted } from "../parts/sketches.js";

import { BROWSE_PAGES as B } from "./parts/destinations.js";
import { browseMetadata } from "./parts/metadata.js";
import { WelcomeBrowseStage } from "./parts/stage.js";

/** Welcome's four frames in the Frames filter, with Highlight components on. */
const HIGHLIGHTED = {
  count: 4,
  filter: {
    viewports: true,
    mobile: true,
    desktop: true,
    light: true,
    dark: true,
    highlight: true,
  },
} as const;

/**
 * Welcome on Browse at 100% with Highlight components on: the masks outline
 * its registered instances, and each label names its instance and opens its
 * selection on Inspect. The reader's pointer rests on the View details
 * Action's link, inside the Action's mask, which still follows. The panel
 * opens scrolled to the Frames section, with the switch on. On a phone, a
 * tap on the same link, under the same masks and labels.
 */
function Highlight({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <WelcomeBrowseStage
      design={B.browseHighlight}
      panel={<WelcomeBrowse frames={HIGHLIGHTED} initial="frames" />}
      pointer={WELCOME_INSTANCES.details.box}
      view={welcomeHighlighted()}
      viewport={viewport}
    />
  );
}

export const browseHighlightScreen = defineScreen({
  ...browseMetadata,
  description:
    "Highlight components on in Browse, at 100%: the masks outline Welcome's registered instances and their labels name them, while the pointer rests on the View details link inside the Action's mask, which still follows. A label selects its component and opens Inspect. On a phone, a tap on the same link follows it, under the same masks and labels.",
  ...artboards({
    desktop: <Highlight viewport="desktop" />,
    mobile: <Highlight viewport="mobile" />,
  }),
  slug: "highlight",
  rationale:
    "In Browse, a highlight only shows where the components are, so a reader finds them without losing the page's own links.",
  title: "Highlight components",
});
