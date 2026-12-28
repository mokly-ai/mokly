import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { PendingProps, type PendingDetails } from "../loading/parts/details.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { useChosenFrame } from "../parts/picked_frames.js";
import { actionSetFrames } from "../parts/set_sketches.js";

import { PROPS_PAGES as P } from "./parts/destinations.js";
import { ChosenVariantInspect } from "./parts/inspect.js";
import { propsState } from "./parts/metadata.js";
import { ChosenVariantArtboard } from "./parts/stage.js";

/** The route's details while they load. */
const LOADING: PendingDetails = { status: "loading" };

/** The route's details after their load failed: Try again loads them again. */
const FAILED: PendingDetails = { status: "failed", retry: P.propsLoading };

/**
 * The Action's variant set with Default chosen on a first page load while
 * the route's details load, or after their load failed. While they load,
 * the stage holds the set from the catalogue index, each frame late with no
 * earlier page, and Props waits, because the details carry the declared
 * order of the fields. After a failure, the stage says that the component
 * could not be shown, and it and Props each offer Try again. No page is
 * ready, so the Layers tree waits for the component preview.
 */
function Loading({
  details,
  viewport,
}: {
  details: PendingDetails;
  viewport: ArtboardViewport;
}) {
  const frames = actionSetFrames();
  const frame = useChosenFrame(frames, "default", viewport);
  const design =
    details.status === "failed" ? P.propsLoadingFailed : P.propsLoading;
  return (
    <ChosenVariantArtboard
      design={design}
      details={details}
      frame={frame}
      frames={frames}
      panel={
        <ChosenVariantInspect
          chosen="default"
          details={details}
          frame={frame}
          frames={frames}
          props={<PendingProps details={details} />}
        />
      }
      viewport={viewport}
    />
  );
}

export const canvasPropsLoadingScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "Default chosen on a first page load while the route's details load: the stage holds the variant set with Default's frame selected, and each late frame holds Loading… alone. Props shows Loading props… and no fields. The Layers tree waits for the component preview. The fields wait for the details, which carry their declared order, so they never move after they show.",
  ...artboardStates(
    {
      state: "loading",
      title: "Loading props",
      desktop: <Loading details={LOADING} viewport="desktop" />,
      mobile: <Loading details={LOADING} viewport="mobile" />,
    },
    [
      propsState(
        "failed",
        "Props failed to load",
        "The route's details could not be loaded: the stage says that the component could not be shown, Props reads Props couldn’t be loaded., and each Try again loads the details again, which opens Loading props. The Layers tree keeps waiting for the component preview.",
        (viewport) => <Loading details={FAILED} viewport={viewport} />,
      ),
    ],
  ),
  slug: "loading",
  title: "Loading props",
});
