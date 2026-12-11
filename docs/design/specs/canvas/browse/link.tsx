import { defineScreen } from "@mokly/mokly";

import { artboards, type ArtboardViewport } from "../../parts/artboards.js";
import { WelcomeBrowse } from "../parts/inspect_welcome.js";

import { BROWSE_PAGES as B } from "./parts/destinations.js";
import { browseMetadata } from "./parts/metadata.js";
import { WelcomeBrowseStage } from "./parts/stage.js";

/**
 * Welcome's link to Details, which lies outside every component, at the box
 * that the built sketch measures.
 */
const LINK = { x: 20, y: 168.125, width: 144, height: 18.75 } as const;

/**
 * Welcome on Browse with the reader's pointer on its link to Details: the
 * canvas draws no outline and no tag, so a click follows the link, as it does
 * in the page. On a phone, a tap on the link follows it too.
 */
function Link({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <WelcomeBrowseStage
      design={B.browseLink}
      panel={<WelcomeBrowse />}
      pointer={LINK}
      viewport={viewport}
    />
  );
}

export const browseLinkScreen = defineScreen({
  ...browseMetadata,
  description:
    "Welcome on Browse with the pointer on Open the details screen, a link outside every component: the canvas draws no outline and no tag, so a click follows the link, as it does in the page. On a phone, a tap on the link follows it too.",
  ...artboards({
    desktop: <Link viewport="desktop" />,
    mobile: <Link viewport="mobile" />,
  }),
  slug: "link",
  rationale:
    "Browse lets a reader use the page as it ships, so nothing on the canvas stands between the pointer and the link.",
  title: "Pointer on a link",
});
