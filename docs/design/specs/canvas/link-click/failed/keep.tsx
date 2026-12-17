import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../../parts/artboards.js";
import type { PendingDetails } from "../../loading/parts/details.js";
import { entryLoadingMetadata } from "../../loading/parts/metadata.js";
import {
  LINK_CLICK_FLOWS as F,
  LINK_CLICK_PAGES as L,
} from "../parts/destinations.js";
import { PendingDetailsBrowse, PendingDetailsInspect } from "../parts/panel.js";
import { FramesArtboard } from "../parts/stage.js";

/**
 * Details' route details after their load failed, by where Try again
 * leads: the painted frames on Browse or on Inspect, which load the details
 * again.
 */
const FAILED = {
  browse: { status: "failed", retry: L.linkClickScreenPainted },
  inspect: { status: "failed", retry: L.linkClickScreenInspect },
} as const satisfies Record<string, PendingDetails>;

/**
 * Details' painted frames stay after its route details failed, and the
 * failure shows in Browse's head alone. On a phone, no sheet is open, as
 * after the tap.
 */
function Keep({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <FramesArtboard
      design={L.linkClickFailedKeep}
      paint="painted"
      panel={<PendingDetailsBrowse details={FAILED.browse} />}
      tab="browse"
      viewport={viewport}
    />
  );
}

/**
 * Details' painted frames on Inspect after the route details failed: Props
 * and Usage show the failure. On a phone, the Inspect sheet is open.
 */
function KeepInspect({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <FramesArtboard
      design={L.linkClickFailedKeepInspect}
      paint="painted"
      panel={
        <PendingDetailsInspect
          design={L.linkClickFailedKeepInspect}
          details={FAILED.inspect}
          viewport={viewport}
        />
      }
      sheet="panel"
      tab="inspect"
      viewport={viewport}
    />
  );
}

export const linkClickKeepScreen = defineScreen({
  ...entryLoadingMetadata,
  description:
    "Decision 2, option A (recommended). Decision 2 is open. Details' route details could not be loaded after its frames showed: the painted frames stay, with the zoom pill, and Browse's head reads Description couldn’t be loaded. with Try again, which loads the details again and opens the painted frames while the details load. Highlight components keeps waiting for the component preview. On a phone, no sheet is open, as after the tap, so the phone shows the frame and no failure. Inspect opens the failure on Inspect. Option C shows this state after a failed first load, and option E shows it with the Layers tree and Highlight components failed too.",
  ...artboardStates(
    {
      state: "keep",
      title: "2A · Keep the frames",
      desktop: <Keep viewport="desktop" />,
      mobile: <Keep viewport="mobile" />,
    },
    [
      {
        colorSchemes: entryLoadingMetadata.colorSchemes,
        description:
          "Decision 2, option A (recommended). Decision 2 is open. The painted frames stay on Inspect after the route details failed: the Layers tree waits for the component preview, Props reads Props couldn’t be loaded. and Usage reads Usage couldn’t be loaded., both unfolded, each with Try again, which loads the details again and opens Inspect while they load. Browse opens the failure on Browse. On a phone, the Inspect sheet is open.",
        desktop: <KeepInspect viewport="desktop" />,
        mobile: <KeepInspect viewport="mobile" />,
        slug: "inspect",
        title: "2A · Inspect after the failure",
      },
    ],
  ),
  slug: "keep",
  title: "2A · Keep the frames",
  useCasePaths: [F.keep],
});
