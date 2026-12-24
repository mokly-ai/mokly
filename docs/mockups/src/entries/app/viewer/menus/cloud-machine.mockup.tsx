import { defineScreen } from "@mokly/mokly";

import {
  ViewerCloudPausedScreen,
  ViewerCloudRunningScreen,
  ViewerCloudStartingScreen,
} from "../../../../screens/product/viewer/cloud-machine-screen";

/** The named screen component that each state draws. */
const screens = {
  default: ViewerCloudRunningScreen,
  starting: ViewerCloudStartingScreen,
  paused: ViewerCloudPausedScreen,
};

export default defineScreen({
  title: "Cloud machine",
  description:
    "Standalone — the status of the branch's cloud machine, open under the bar's cloud: green and Running, what the stage shows, and when the machine pauses. The cloud stands before History, only while the open branch has a cloud machine. A narrow bar and a phone draw no cloud and start More with the same status.",

  tags: ["product", "canvas", "viewer", "menu"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "starting", "paused"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "starting",
      title: "Cloud machine · Starting",
      description:
        "Standalone — the machine starts: a sheen sweeps over the grey cloud, and the status lists the setup steps, done up to the one that runs. A reader who asks for reduced motion gets the cloud without the sweep.",
      tags: ["product", "canvas", "viewer", "menu"],
      props: { state: "starting" },
    },
    {
      slug: "paused",
      title: "Cloud machine · Paused",
      description:
        "Standalone — the machine is paused and its cloud is grey: the stage shows the published screens of the commit that the status names, and a message to Claude starts the machine again.",
      tags: ["product", "canvas", "viewer", "menu"],
      props: { state: "paused" },
    },
  ],
});
