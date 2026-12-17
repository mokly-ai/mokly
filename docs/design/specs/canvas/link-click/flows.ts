import { defineUseCase } from "@mokly/mokly";

import { entryLoadingMetadata } from "../loading/parts/metadata.js";
import { CANVAS_PAGES as C } from "../parts/destinations.js";

import { LINK_CLICK_PAGES as L } from "./parts/destinations.js";
import { CLICK_STEPS } from "./parts/flow_steps.js";

/** The last step of a success flow: Details, loaded, on Browse. */
const LOADED = { screenPath: C.added, title: "Details arrive" } as const;

export const linkClickTodayFlow = defineUseCase({
  relatedDocs: entryLoadingMetadata.relatedDocs,
  description:
    "Today's shell. A click on Welcome's link opens Details: the stage shows Loading preview… until the route details arrive, and then Details' frames.",
  slug: "today-flow",
  steps: [
    CLICK_STEPS.click,
    { screenPath: L.linkClickToday, title: "Loading preview" },
    LOADED,
  ],
  title: "Today · After a link click",
});

export const linkClickFramesFlow = defineUseCase({
  relatedDocs: entryLoadingMetadata.relatedDocs,
  description:
    "Decision 1, option A (chosen). A click on Welcome's link opens Details: its frames mount at the click, blank, then paint while the route details load, and then the details arrive.",
  slug: "frames-flow",
  steps: [...CLICK_STEPS.frames, LOADED],
  title: "1A · After a link click",
});
