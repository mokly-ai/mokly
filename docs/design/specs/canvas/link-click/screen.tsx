import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import type { PendingDetails } from "../loading/parts/details.js";
import { entryLoadingMetadata } from "../loading/parts/metadata.js";

import {
  LINK_CLICK_FLOWS as F,
  LINK_CLICK_PAGES as L,
} from "./parts/destinations.js";
import { PendingDetailsBrowse, PendingDetailsInspect } from "./parts/panel.js";
import { FramesArtboard, type FramesPaint } from "./parts/stage.js";

/** Details' route details while they load, from the click on. */
const LOADING: PendingDetails = { status: "loading" };

/**
 * Details on Browse from the click on, while its route details load: the
 * four frames mount from the catalogue index at the click, blank until
 * their documents paint, or painted. Browse waits for the details. On a
 * phone, the reader tapped the link with no sheet open, so no sheet opens.
 */
function Frames({
  paint,
  viewport,
}: {
  paint: FramesPaint;
  viewport: ArtboardViewport;
}) {
  return (
    <FramesArtboard
      design={
        paint === "painted" ? L.linkClickScreenPainted : L.linkClickScreen
      }
      paint={paint}
      panel={<PendingDetailsBrowse details={LOADING} />}
      tab="browse"
      viewport={viewport}
    />
  );
}

/**
 * Details' painted frames on Inspect while the route details load. On a
 * phone, the Inspect sheet is open.
 */
function Inspect({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <FramesArtboard
      design={L.linkClickScreenInspect}
      paint="painted"
      panel={
        <PendingDetailsInspect
          design={L.linkClickScreenInspect}
          details={LOADING}
          viewport={viewport}
        />
      }
      sheet="panel"
      tab="inspect"
      viewport={viewport}
    />
  );
}

/** The flows that step through the frames at the click. */
const FRAME_FLOWS = [F.frames, F.keep, F.replace, F.line] as const;

export const linkClickScreenScreen = defineScreen({
  ...entryLoadingMetadata,
  description:
    "Decision 1, option A (chosen). Details right after a click on Welcome's link: its four frames mount from the catalogue index at the click, while the route details load. Each frame is blank until its document paints: the surface of its scheme, its ring, its label, and its size tag. The section head names Details and its Added status, and the zoom pill shows the fit of Details' own Browse. Browse shows the title, the status, and the Details rows at once, Loading description… in place of the description, and Highlight components waits for the component preview. On a phone, no sheet opens: the entry bar picks the opening frame, which is blank, and the dock holds Fit.",
  ...artboardStates(
    {
      state: "blank",
      title: "1A · Frames at the click",
      desktop: <Frames paint="blank" viewport="desktop" />,
      mobile: <Frames paint="blank" viewport="mobile" />,
    },
    [
      {
        colorSchemes: entryLoadingMetadata.colorSchemes,
        description:
          "Decision 1, option A (chosen). Details' frames show its painted documents, while the route details still load: Browse still shows Loading description…, and Highlight components still waits for the component preview. Inspect opens the same frames on Inspect.",
        desktop: <Frames paint="painted" viewport="desktop" />,
        mobile: <Frames paint="painted" viewport="mobile" />,
        slug: "painted",
        title: "1A · Frames painted, details loading",
        useCasePaths: FRAME_FLOWS,
      },
      {
        colorSchemes: entryLoadingMetadata.colorSchemes,
        description:
          "Decision 1, option A (chosen). Details' painted frames on Inspect while the route details load: the Layers tree waits for the component preview, the Selection section shows its hint, and Props and Usage stand unfolded with Loading props… and Loading usage…, both with no count. Browse opens the painted frames on Browse. On a phone, the Inspect sheet is open.",
        desktop: <Inspect viewport="desktop" />,
        mobile: <Inspect viewport="mobile" />,
        slug: "inspect",
        title: "1A · Inspect while details load",
      },
    ],
  ),
  slug: "screen",
  title: "1A · Frames at the click",
  useCasePaths: FRAME_FLOWS,
});
