import { defineScreen } from "@mokly/mokly";

import { artboards, type ArtboardViewport } from "../../../parts/artboards.js";
import { entryLoadingMetadata } from "../../loading/parts/metadata.js";
import {
  LINK_CLICK_FLOWS as F,
  LINK_CLICK_PAGES as L,
} from "../parts/destinations.js";
import { FailureLine } from "../parts/failure_line.js";
import { PendingDetailsBrowse } from "../parts/panel.js";
import { FramesArtboard } from "../parts/stage.js";

/**
 * Details' route details after their load failed: Try again loads them
 * again and opens the painted frames while they load.
 */
const FAILED = {
  status: "failed",
  retry: L.linkClickScreenPainted,
} as const;

/**
 * Details' painted frames stay after its route details failed, and one
 * failure line with Try again stands after Details' title and status: in
 * the section head on the canvas, and on a second row of the compact entry
 * bar, so that a phone shows it with no sheet open. Browse's head shows the
 * failure too.
 */
function Line({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <FramesArtboard
      design={L.linkClickFailedLine}
      notice={<FailureLine details={FAILED} />}
      paint="painted"
      panel={<PendingDetailsBrowse details={FAILED} />}
      tab="browse"
      viewport={viewport}
    />
  );
}

export const linkClickLineScreen = defineScreen({
  ...entryLoadingMetadata,
  description:
    "Decision 2, option D. Decision 2 is open. Details' route details could not be loaded after its frames showed: the painted frames stay, and one line, Description, props, and usage couldn’t be loaded., with Try again stands after Details' title and status. On desktop it stands in the section head above the frames. On a phone it stands on a second row of the compact entry bar, so it shows with no sheet open. The line's text is new copy for this option. Browse's head reads Description couldn’t be loaded. with Try again, and Highlight components keeps waiting for the component preview. Each Try again loads the details again and opens the painted frames while they load.",
  ...artboards({
    desktop: <Line viewport="desktop" />,
    mobile: <Line viewport="mobile" />,
  }),
  slug: "line",
  title: "2D · A failure line on the canvas",
  useCasePaths: [F.line],
});
