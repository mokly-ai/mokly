import { defineScreen } from "@mokly/mokly";

import { artboards } from "../../parts/artboards.js";
import { WelcomeModeArtboard } from "../parts/changes_stage.js";
import { canvasDesignMetadata } from "../parts/metadata.js";

export const canvasChangesOverlayScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "Overlay compares every frame in place: the current version at half strength over the version before. A press in Desktop · Light made it the active frame, so the other three frames dim, while both versions in it stay clear. On a phone, the one frame shows the overlay, and nothing dims.",
  ...artboards({
    desktop: (
      <WelcomeModeArtboard
        active="desktop-light"
        mode="overlay"
        viewport="desktop"
      />
    ),
    mobile: <WelcomeModeArtboard mode="overlay" viewport="mobile" />,
  }),
  slug: "overlay",
  title: "Overlay",
});
