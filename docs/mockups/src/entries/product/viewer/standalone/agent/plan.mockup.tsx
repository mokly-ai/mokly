import { defineScreen } from "@mokly/mokly";

import {
  AgentPlanReaderScreen,
  AgentPlanScreen,
} from "../../../../../screens/product/viewer/agent-start-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentPlanScreen,
  reader: AgentPlanReaderScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome.md",
  "docs/product-direction.md",
];

export default defineScreen({
  title: "Agent · Private project on Free",
  description:
    "Agent — a private project of a Free workspace starts no session. An owner opens Billing from the panel.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "plan"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "reader"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "reader",
      title: "Agent · Private project on Free · Reader",
      description:
        "Agent — the same refusal read by a member who is not an owner, with the sentence that asks an owner.",
      tags: ["product", "canvas", "viewer", "agent", "reader"],
      props: { state: "reader" },
    },
  ],
});
