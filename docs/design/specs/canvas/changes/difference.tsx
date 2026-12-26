import { defineScreen } from "@mokly/mokly";

import { artboards } from "../../parts/artboards.js";
import { WelcomeModeArtboard } from "../parts/changes_stage.js";
import { canvasDesignMetadata } from "../parts/metadata.js";

export const canvasChangesDifferenceScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "Difference blends the current version with the version before on every frame, so what stayed the same turns dark and what changed stands out. On a phone, the one frame shows the blend.",
  ...artboards({
    desktop: <WelcomeModeArtboard mode="difference" viewport="desktop" />,
    mobile: <WelcomeModeArtboard mode="difference" viewport="mobile" />,
  }),
  slug: "difference",
  title: "Difference",
});
