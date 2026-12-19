import { defineScreen } from "@mokly/mokly";

import {
  OptionBDetachedScreen,
  OptionBScreen,
  OptionBSelectorScreen,
} from "../../../../../../screens/product/viewer/machine-place-b";

/** The named screen component that each state draws. */
const screens = {
  default: OptionBScreen,
  selector: OptionBSelectorScreen,
  detached: OptionBDetachedScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Machine place · B · Its own row",
  description:
    "Option B — each machine has its own address and its own row in the branch selector. The pill names the machine cal-e2b-dev, and the line under the tab row names its checkout's branch. The branch's own address keeps its sandbox and its sessions. A detached checkout connects.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "machine-place"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "selector", "detached"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "selector",
      title: "Machine place · B · Branch selector",
      description:
        "Option B — a Machines group above Branches: cal-e2b-dev with Cal and feature/pricing-cards, and alex-mbp with Alex and Detached.",
      tags: ["product", "canvas", "viewer", "agent", "machine-place"],
      props: { state: "selector" },
    },
    {
      slug: "detached",
      title: "Machine place · B · Detached checkout",
      description:
        "Option B — Cal reads Alex's machine alex-mbp, whose checkout is detached during a rebase. Only Alex sends turns, so the row has no + and a line takes the composer's place.",
      tags: ["product", "canvas", "viewer", "agent", "machine-place"],
      props: { state: "detached" },
    },
  ],
});
