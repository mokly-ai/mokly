import { defineScreen } from "@mokly/mokly";

import { artboards } from "../../parts/artboards.js";
import { WelcomeModeArtboard } from "../parts/changes_stage.js";
import { canvasDesignMetadata } from "../parts/metadata.js";

export const canvasChangesSideBySideScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "Side by side shows every frame as a pair: the version before beside the current version, in the frame's row. The mode is chosen in the Changes section of Browse, whose Scroll together and Refresh follow the row of modes. The Frames filter chooses the frames, so a reader who hides Mobile or Dark sees the other pairs, which Fit then shows larger. On a phone, the two versions of Mobile · Light, or of Mobile · Dark in a Dark appearance, stand side by side, and the frame picker shows another frame's pair.",
  ...artboards({
    desktop: <WelcomeModeArtboard mode="side-by-side" viewport="desktop" />,
    mobile: <WelcomeModeArtboard mode="side-by-side" viewport="mobile" />,
  }),
  slug: "side-by-side",
  title: "Side by side",
});
