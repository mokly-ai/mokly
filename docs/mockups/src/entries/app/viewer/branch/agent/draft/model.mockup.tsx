import { defineScreen } from "@mokly/mokly";

import { AgentDraftModelScreen } from "../../../../../../screens/product/viewer/agent-session-screens";

export default defineScreen({
  title: "Agent · New session · Model and effort",
  description:
    "Agent — Cal pressed the model menu in the composer of the draft tab. The menu over it lists the models, Opus, Sonnet and Haiku, then the efforts, Low, Medium, High, Extra high and Max, with his choice, Opus at High, marked. A pick changes its part of the choice and closes the menu, and the next message carries both.",
  tags: ["product", "canvas", "viewer", "agent", "model"],
  render: (_props, { viewport }) => (
    <AgentDraftModelScreen viewport={viewport} />
  ),
});
