import { defineScreen } from "@mokly/mokly";

import {
  AgentCreditsSpentReaderScreen,
  AgentCreditsSpentScreen,
} from "../../../../../../screens/product/viewer/agent-credit-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentCreditsSpentScreen,
  reader: AgentCreditsSpentReaderScreen,
};

export default defineScreen({
  title: "Agent · Session minutes spent on Free",
  description:
    "Agent — a Free workspace used its session minutes for the month. The branch's sandbox pauses, so the stage shows the branch's newest publication. The notice says when sessions resume, and an owner can upgrade to Team.",
  tags: ["product", "canvas", "viewer", "agent", "spent"],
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
      title: "Agent · Session minutes spent on Free · Reader",
      description:
        "Agent — the same notice for Alex, an admin who is not an owner, on his own session: no Upgrade to Team, and the sentence that asks an owner.",
      tags: ["product", "canvas", "viewer", "agent", "reader"],
      props: { state: "reader" },
    },
  ],
});
