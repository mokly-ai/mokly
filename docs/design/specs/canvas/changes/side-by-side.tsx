import { defineScreen } from "@mokly/mokly";

import { artboards } from "../../parts/artboards.js";
import { WelcomeChangesArtboard } from "../parts/changes_stage.js";
import { canvasChangesMetadata } from "../parts/metadata.js";

export const canvasChangesSideBySideScreen = defineScreen({
  ...canvasChangesMetadata,
  description:
    "Side by side compares one frame, which the frame chips choose: the version before beside the current version of Desktop · Light. On a phone, the two versions of Mobile · Light, or of Mobile · Dark in a Dark appearance, stand side by side, and the frame picker shows another frame's pair. Eight frames do not fit a readable zoom, so one pair takes the largest zoom that fits both versions.",
  ...artboards({
    desktop: <WelcomeChangesArtboard mode="side-by-side" viewport="desktop" />,
    mobile: <WelcomeChangesArtboard mode="side-by-side" viewport="mobile" />,
  }),
  slug: "side-by-side",
  title: "Side by side",
});
