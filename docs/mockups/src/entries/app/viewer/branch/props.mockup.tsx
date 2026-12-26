import { defineScreen } from "@mokly/mokly";

import {
  ViewerPropsFailedScreen,
  ViewerPropsLiveScreen,
  ViewerPropsNoMinutesScreen,
  ViewerPropsScreen,
} from "../../../../screens/product/viewer/props-edit-screens";

/** The named screen component that each state draws. */
const screens = {
  default: ViewerPropsScreen,
  live: ViewerPropsLiveScreen,
  failed: ViewerPropsFailedScreen,
  "no-minutes": ViewerPropsNoMinutesScreen,
};

export default defineScreen({
  title: "Branch · Prop edit",
  description:
    "Standalone — Cal selected the hero of Home on the stored screens and changed its tone on the Props tab of Inspect. The first edit starts the live screens of the same commit: the stored screens stay clear and undimmed, with no cover, Updating preview… stands at the top of the stage, where the package puts the status of each edit whose render waits, and the full bar's cloud is in its starting state. A phone shows the form in the open Inspect sheet, under the stage and its status.",
  tags: ["product", "canvas", "viewer", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "live", "failed", "no-minutes"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "live",
      title: "Branch · Prop edit · Live",
      description:
        "Standalone — the live screens are ready: the frames show the hero's action in the accent tone, the cloud runs, and Inspect, its Props tab and the selection stay as they were.",
      tags: ["product", "canvas", "viewer", "default"],
      props: { state: "live" },
    },
    {
      slug: "failed",
      title: "Branch · Prop edit · Couldn’t start",
      description:
        "Standalone — the live screens could not start: the stored screens stay, the form keeps the edit and says Editing could not start., with Try again. A machine that failed to start has none, so the bar draws no cloud.",
      tags: ["product", "canvas", "viewer", "error"],
      props: { state: "failed" },
    },
    {
      slug: "no-minutes",
      title: "Branch · Prop edit · No minutes",
      description:
        "Standalone — the workspace has no session minutes left, so no live screens start: Props shows the saved props, read-only, with the view sandbox's words for when the live screens resume. No machine starts, so the bar draws no cloud.",
      tags: ["product", "canvas", "viewer", "empty"],
      props: { state: "no-minutes" },
    },
  ],
});
