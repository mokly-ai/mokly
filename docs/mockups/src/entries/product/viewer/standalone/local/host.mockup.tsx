import { defineScreen } from "@mokly/mokly";

import {
  HostFailedScreen,
  HostMissingScreen,
  HostNewScreen,
  HostOldScreen,
  HostStartingScreen,
} from "../../../../../screens/product/viewer/local-host-screens";

/** The named screen component that each state draws. */
const screens = {
  default: HostStartingScreen,
  failed: HostFailedScreen,
  "cli-missing": HostMissingScreen,
  "cli-old": HostOldScreen,
  "cli-new": HostNewScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups-mac-app.md",
  "docs/protocol/cloud/desktop-app.md",
  "docs/protocol/cloud/viewer-host.md",
];

export default defineScreen({
  title: "Local · Host starting",
  description:
    "Host states — the app starts the hidden mokly host in the checkout: the pill says Starting, and the stage's waiting card names the start.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "mac-app", "local", "host", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: {
        enum: ["default", "failed", "cli-missing", "cli-old", "cli-new"],
      },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "failed",
      title: "Local · Host failed",
      description:
        "Host states — the host stopped with an error: the card shows its message and Try again, and the pill says Stopped.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "host",
        "failed",
      ],
      props: { state: "failed" },
    },
    {
      slug: "cli-missing",
      title: "Local · CLI missing",
      description:
        "Host states — the checkout has no Mokly CLI in its own dependencies, so the app asks for an install in the checkout, with Try again.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "host",
        "cli-missing",
      ],
      props: { state: "cli-missing" },
    },
    {
      slug: "cli-old",
      title: "Local · CLI too old",
      description:
        "Host states — the checkout's Mokly CLI is older than the first release with the host command, so the app asks for an update of the checkout's package, with both versions.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "host",
        "cli-old",
      ],
      props: { state: "cli-old" },
    },
    {
      slug: "cli-new",
      title: "Local · CLI too new",
      description:
        "Host states — the checkout's Mokly CLI speaks a host version that the app does not know, so the app asks for its own update.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "host",
        "cli-new",
      ],
      props: { state: "cli-new" },
    },
  ],
});
