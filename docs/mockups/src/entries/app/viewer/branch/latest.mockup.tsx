import { defineScreen } from "@mokly/mokly";

import {
  ViewerLatestFailedScreen,
  ViewerLatestOlderScreen,
  ViewerLatestScreen,
  ViewerLatestStartingScreen,
  ViewerLatestWaitingScreen,
} from "../../../../screens/product/viewer/latest-screens";

/** The named screen component that each state draws. */
const screens = {
  default: ViewerLatestScreen,
  waiting: ViewerLatestWaitingScreen,
  starting: ViewerLatestStartingScreen,
  failed: ViewerLatestFailedScreen,
  older: ViewerLatestOlderScreen,
};

export default defineScreen({
  title: "Branch · View latest",
  description:
    "Standalone — the branch's newest commit has no stored render, so the stage shows the newest stored render at once and the chrome names the newest commit. Here it is ready: the full bar offers View latest beside the pill, and the compact bar and a phone offer it in a small note above the dock, with the commit's short SHA. Nothing moves the reader on its own.",
  tags: ["product", "canvas", "viewer", "latest"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "waiting", "starting", "failed", "older"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "waiting",
      title: "Branch · View latest · Getting ready",
      description:
        "Standalone — the newest commit's build runs, so the viewer waits for it: beside the pill, a small spinner and the commit's short SHA with getting ready, and the same words in the compact bar's note. No machine starts, so the bar draws no cloud.",
      tags: ["product", "canvas", "viewer", "latest"],
      props: { state: "waiting" },
    },
    {
      slug: "starting",
      title: "Branch · View latest · Live start",
      description:
        "Standalone — no build of the newest commit runs, so a machine starts its live screens: the same getting ready beside the pill, and the full bar's cloud in its starting state.",
      tags: ["product", "canvas", "viewer", "latest"],
      props: { state: "starting" },
    },
    {
      slug: "failed",
      title: "Branch · View latest · Couldn’t get ready",
      description:
        "Standalone — the newest commit could not get ready, because its build or its live start failed: its short SHA with couldn’t get ready, and View latest, which opens the commit, whose stage says what failed and offers its own retry. A machine that failed to start has none, so the bar draws no cloud.",
      tags: ["product", "canvas", "viewer", "latest"],
      props: { state: "failed" },
    },
    {
      slug: "older",
      title: "Branch · View latest · Older commit",
      description:
        "Standalone — an address that pins an older commit of the branch at one view, as View original opens the promo banner's thread: the commit where the thread started, on Home at Desktop · Light, the view that the address names. The stage shows the desktop frames, with Mobile off in the Frames filter, because the scheme toggles start on at a load, and a phone shows the desktop light frame. The address names no thread, so the right panel opens on Browse. The newest commit's build runs, so the bar offers it as getting ready.",
      tags: ["product", "canvas", "viewer", "latest"],
      props: { state: "older" },
    },
  ],
});
