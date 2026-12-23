import { defineScreen } from "@mokly/mokly";

import { AgentUnreadableScreen } from "../../../../../screens/product/viewer/agent-read-screens";

export default defineScreen({
  title: "Agent · Branch couldn’t load",
  description:
    "Agent — the Agent tab couldn’t read Cal's agent branch. Its body says The agent branch couldn’t load, with Try again, which reads the branch again, and Details with the request reference. The pill and the stage keep the branch's newest publication.",
  tags: ["product", "canvas", "viewer", "agent", "error"],
  render: (_props, { viewport }) => (
    <AgentUnreadableScreen viewport={viewport} />
  ),
});
