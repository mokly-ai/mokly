import { defineScreen } from "@mokly/mokly";

import { artboards, type ArtboardViewport } from "../../../parts/artboards.js";
import type { PendingDetails } from "../../loading/parts/details.js";
import { entryLoadingMetadata } from "../../loading/parts/metadata.js";
import {
  LINK_CLICK_FLOWS as F,
  LINK_CLICK_PAGES as L,
} from "../parts/destinations.js";
import { PendingDetailsBrowse } from "../parts/panel.js";
import { CardArtboard } from "../parts/stage.js";

/**
 * Details' route details after their load failed: Try again opens the
 * frames at the click, because they mount again from the catalogue index
 * while the details load again.
 */
const FAILED: PendingDetails = { status: "failed", retry: L.linkClickScreen };

/**
 * The stage replaces Details' frames with today's unavailable state after
 * the route details failed, and Browse's head shows the failure too.
 */
function Replace({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <CardArtboard
      design={L.linkClickFailedReplace}
      details={FAILED}
      panel={<PendingDetailsBrowse details={FAILED} />}
      viewport={viewport}
    />
  );
}

export const linkClickReplaceScreen = defineScreen({
  ...entryLoadingMetadata,
  description:
    "Decision 2, option B. Decision 2 is open. After the route details failed, the stage replaces Details' frames with today's unavailable state: This screen could not be shown, with Try again. Browse's head reads Description couldn’t be loaded. with Try again. The canvas holds no section, so the desktop has no zoom pill. On a phone, no sheet is open, the stage shows the state, and the dock has no Fit. Each Try again mounts the frames again from the catalogue index while the details load again. Option C shows this state after a failed Serve publication refresh.",
  ...artboards({
    desktop: <Replace viewport="desktop" />,
    mobile: <Replace viewport="mobile" />,
  }),
  slug: "replace",
  title: "2B · Replace the stage",
  useCasePaths: [F.replace],
});
