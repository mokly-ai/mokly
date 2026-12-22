import { defineScreen } from "@mokly/mokly";

import { artboardStates } from "../../parts/artboards.js";
import { canvasDesignMetadata } from "../parts/metadata.js";

import {
  DefaultStateArtboard,
  type DefaultState,
} from "./parts/default_state.js";
import { PROPS_PAGES as P } from "./parts/destinations.js";
import { propsState } from "./parts/metadata.js";
import { DEFAULT_SAVED } from "./parts/values.js";

/** Default's saved props in read-only fields while editing starts. */
const PREPARING: DefaultState = {
  design: P.propsPreparing,
  form: "preparing",
  values: DEFAULT_SAVED,
  preview: DEFAULT_SAVED,
};

/** The same fields after editing could not start. */
const FAILED: DefaultState = {
  design: P.propsPreparingFailed,
  form: "preparing-failed",
  values: DEFAULT_SAVED,
  preview: DEFAULT_SAVED,
};

export const canvasPropsPreparingScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "Until local Serve installs editing, Props shows Default's saved props in read-only fields under Preparing to edit props…. Browsing keeps working, and a later refresh keeps editing available once it starts. The fields keep their place, so they do not move when they turn editable.",
  ...artboardStates(
    {
      state: "preparing",
      title: "Preparing to edit",
      desktop: <DefaultStateArtboard state={PREPARING} viewport="desktop" />,
      mobile: <DefaultStateArtboard state={PREPARING} viewport="mobile" />,
    },
    [
      propsState(
        "failed",
        "Editing could not start",
        "Editing could not start: the saved props stay readable in read-only fields, browsing keeps working, and Try again asks Serve again, which opens Preparing to edit.",
        (viewport) => (
          <DefaultStateArtboard state={FAILED} viewport={viewport} />
        ),
      ),
    ],
  ),
  slug: "preparing",
  title: "Preparing to edit",
});
