import { defineScreen } from "@mokly/mokly";

import {
  OptionASandboxScreen,
  OptionAScreen,
  OptionASelectorScreen,
} from "../../../../../../screens/product/viewer/machine-place-a";

/** The named screen component that each state draws. */
const screens = {
  default: OptionAScreen,
  selector: OptionASelectorScreen,
  sandbox: OptionASandboxScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Machine place · A · Under its branch",
  description:
    "Option A — the machine shows under the branch of its checkout, beside the sessions of the branch's sandbox. The tab row mixes Alex's sandbox session with Cal's session on cal-e2b-dev, which the machine glyph marks, and the stage's tag row asks for the source of the screens: Sandbox or cal-e2b-dev. A checkout with no branch is refused, and a branch switch moves the machine to another branch address.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "machine-place"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "selector", "sandbox"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "selector",
      title: "Machine place · A · Branch selector",
      description:
        "Option A — the branch selector keeps one row for feature/pricing-cards, whose detail names both sources of live screens, the sandbox and cal-e2b-dev.",
      tags: ["product", "canvas", "viewer", "agent", "machine-place"],
      props: { state: "selector" },
    },
    {
      slug: "sandbox",
      title: "Machine place · A · Stage on the sandbox",
      description:
        "Option A — the stage's source set to Sandbox while the shown session, Cal's Card heights, runs on cal-e2b-dev.",
      tags: ["product", "canvas", "viewer", "agent", "machine-place"],
      props: { state: "sandbox" },
    },
  ],
});
