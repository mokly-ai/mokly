import { defineScreen } from "@mokly/mokly";

import { artboards } from "../parts/artboards.js";

import { CANVAS_PAGES } from "./parts/destinations.js";
import { canvasDesignMetadata } from "./parts/metadata.js";
import { WelcomeOverview } from "./parts/welcome_overview.js";

export const canvasOverviewScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "The Canvas viewer: a screen opens as four frames on a dot-grid canvas, between the floating catalogue and the right panel, which opens on Browse. On a phone, one frame with the dock, which names Browse. The panel's tab sets what a click on a frame does: Browse uses the page, Inspect selects, and Changes compares. Beside the zoom pill, the Keyboard shortcuts button opens the key sheet.",
  ...artboards({
    desktop: (
      <WelcomeOverview design={CANVAS_PAGES.overview} viewport="desktop" />
    ),
    mobile: (
      <WelcomeOverview design={CANVAS_PAGES.overview} viewport="mobile" />
    ),
  }),
  slug: "overview",
  title: "Canvas viewer",
});
