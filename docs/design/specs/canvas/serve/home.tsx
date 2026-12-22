import { defineScreen } from "@mokly/mokly";

import { artboards } from "../../parts/artboards.js";
import { TopBarHostScope } from "../../parts/top_bar.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { Home } from "../stage/home.js";

/**
 * The catalogue home as the npm package's Serve draws it: the package's own
 * top bar, with the appearance selector and no host slots.
 */
export const serveHomeScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "The catalogue home in the npm package's Serve: the package's own top bar, with the search, the tag picker and the appearance selector, and none of the cloud's controls. Nothing is selected, so the canvas holds the home guidance. On a phone, the catalogue sheet is open.",
  ...artboards({
    desktop: (
      <TopBarHostScope host="serve">
        <Home viewport="desktop" />
      </TopBarHostScope>
    ),
    mobile: (
      <TopBarHostScope host="serve">
        <Home viewport="mobile" />
      </TopBarHostScope>
    ),
  }),
  slug: "home",
  title: "Home",
});
