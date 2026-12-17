import { defineUseCase } from "@mokly/mokly";

import { entryLoadingMetadata } from "../../loading/parts/metadata.js";
import { LINK_CLICK_PAGES as L } from "../parts/destinations.js";
import { CLICK_STEPS } from "../parts/flow_steps.js";

export const linkClickKeepFlow = defineUseCase({
  relatedDocs: entryLoadingMetadata.relatedDocs,
  description:
    "Decision 2, option A (recommended). Decision 2 is open. Details' frames mount at the click and paint, then its route details fail: the frames stay, and Browse's head shows the failure with Try again.",
  slug: "keep-flow",
  steps: [
    ...CLICK_STEPS.frames,
    { screenPath: L.linkClickFailedKeep, title: "Details fail" },
  ],
  title: "2A · A detail fails",
});

export const linkClickReplaceFlow = defineUseCase({
  relatedDocs: entryLoadingMetadata.relatedDocs,
  description:
    "Decision 2, option B. Decision 2 is open. Details' frames mount at the click and paint, then its route details fail: the stage replaces the frames with the unavailable state and Try again.",
  slug: "replace-flow",
  steps: [
    ...CLICK_STEPS.frames,
    { screenPath: L.linkClickFailedReplace, title: "Details fail" },
  ],
  title: "2B · A detail fails",
});

export const linkClickLineFlow = defineUseCase({
  relatedDocs: entryLoadingMetadata.relatedDocs,
  description:
    "Decision 2, option D. Decision 2 is open. Details' frames mount at the click and paint, then its route details fail: the frames stay, and one failure line with Try again stands after Details' title on the canvas.",
  slug: "line-flow",
  steps: [
    ...CLICK_STEPS.frames,
    { screenPath: L.linkClickFailedLine, title: "Details fail" },
  ],
  title: "2D · A detail fails",
});
