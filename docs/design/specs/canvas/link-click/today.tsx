import { defineScreen } from "@mokly/mokly";

import { artboards, type ArtboardViewport } from "../../parts/artboards.js";
import type { PendingDetails } from "../loading/parts/details.js";
import { entryLoadingMetadata } from "../loading/parts/metadata.js";

import {
  LINK_CLICK_FLOWS as F,
  LINK_CLICK_PAGES as L,
} from "./parts/destinations.js";
import { PendingDetailsBrowse } from "./parts/panel.js";
import { CardArtboard } from "./parts/stage.js";

/** Details' route details while they load, right after the click. */
const LOADING: PendingDetails = { status: "loading" };

/**
 * Details right after a click on Welcome's link in today's shell: the
 * route commits from the catalogue index, so the catalogue selects Details
 * and Browse shows its head at once, while the stage holds
 * `Loading preview…` until the route details arrive. On a phone, the reader
 * tapped the link with no sheet open, so no sheet opens.
 */
function Today({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <CardArtboard
      design={L.linkClickToday}
      details={LOADING}
      panel={<PendingDetailsBrowse details={LOADING} />}
      viewport={viewport}
    />
  );
}

export const linkClickTodayScreen = defineScreen({
  ...entryLoadingMetadata,
  description:
    "Today's shell. Details right after a click on Welcome's link Open the details screen: the catalogue in All selects Details, and the stage holds Loading preview… in place of the frames until the route details arrive, so it draws no zoom pill and the dock no Fit. Browse shows Details' title, Added status, and Details rows from the index at once, Loading description… in place of the description, and Highlight components waits for the component preview. On a phone, no sheet opens, and the compact entry bar names Details with its frame picker. design/canvas/loading/entry draws the same stage after a full page load.",
  ...artboards({
    desktop: <Today viewport="desktop" />,
    mobile: <Today viewport="mobile" />,
  }),
  slug: "today",
  title: "Today · Loading preview",
  useCasePaths: [F.today],
});
