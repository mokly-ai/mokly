import { defineScreen } from "@mokly/mokly";

import { artboards, type ArtboardViewport } from "../../parts/artboards.js";
import { WelcomeBrowse } from "../parts/inspect_welcome.js";

import { BROWSE_PAGES as B } from "./parts/destinations.js";
import { browseMetadata } from "./parts/metadata.js";
import { WelcomeBrowseStage } from "./parts/stage.js";

/**
 * Welcome on Browse after the reader selected its View details Action on
 * Inspect: the selection stays, but only Inspect draws it, so the canvas,
 * still zoomed onto Mobile · Light, draws no outline and lights no label.
 * On a phone, the dock names Browse, and no pill stands above it.
 */
function Selection({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <WelcomeBrowseStage
      design={B.browseSelection}
      panel={<WelcomeBrowse />}
      viewport={viewport}
    />
  );
}

export const browseSelectionScreen = defineScreen({
  ...browseMetadata,
  description:
    "Welcome on Browse after the View details Action was selected on Inspect: the selection stays, but only Inspect draws it, so the canvas, still zoomed onto Mobile · Light, draws no outline, and the Inspect tab shows the selection again. Mobile · Light stays the active frame, so the other frames dim. On a phone, the dock names Browse, and no pill stands above it.",
  ...artboards({
    desktop: <Selection viewport="desktop" />,
    mobile: <Selection viewport="mobile" />,
  }),
  slug: "selection",
  rationale:
    "A reader can use the page between two looks at the same selection, because Browse keeps the selection without drawing it.",
  title: "Selection kept",
});
