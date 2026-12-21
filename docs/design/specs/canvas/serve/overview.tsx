import { defineScreen } from "@mokly/mokly";

import { artboards } from "../../parts/artboards.js";
import { TopBarHostScope } from "../../parts/top_bar.js";
import { CANVAS_PAGES } from "../parts/destinations.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { WelcomeOverview } from "../parts/welcome_overview.js";

/**
 * The Overview as the npm package's Serve draws it: the package's own top
 * bar, with the appearance selector and no host slots, over the same
 * canvas as the cloud's Overview.
 */
export const serveOverviewScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "The Overview in the npm package's Serve: the package's own top bar, with the search, the tag picker and the appearance selector, and none of the cloud's controls. The canvas, the catalogue and the right panel are the same as in the cloud's Overview.",
  ...artboards({
    desktop: (
      <TopBarHostScope host="serve">
        <WelcomeOverview design={CANVAS_PAGES.overview} viewport="desktop" />
      </TopBarHostScope>
    ),
    mobile: (
      <TopBarHostScope host="serve">
        <WelcomeOverview design={CANVAS_PAGES.overview} viewport="mobile" />
      </TopBarHostScope>
    ),
  }),
  slug: "overview",
  title: "Overview",
});
