import { defineScreen } from "@mokly/mokly";

import { artboards } from "../../parts/artboards.js";
import { WelcomeModeArtboard } from "../parts/changes_stage.js";
import { canvasDesignMetadata } from "../parts/metadata.js";

export const canvasChangesCurrentScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "Welcome on Browse in Current: the frames show the current version, and the Changes section below the entry's details holds the compare modes and the closed fold of the comparison details. Mokly Cloud adds its check under the section's heading; the open-source panel leaves that place empty. The change stepper on the canvas, left of the zoom pill, gives the entry's place among the branch's eleven changes, in the order of the catalogue's Changes filter. On a phone, the panel sheet is open with the same section, and it covers the stepper.",
  ...artboards({
    desktop: <WelcomeModeArtboard mode="current" viewport="desktop" />,
    mobile: <WelcomeModeArtboard mode="current" viewport="mobile" />,
  }),
  slug: "current",
  title: "Current",
});
