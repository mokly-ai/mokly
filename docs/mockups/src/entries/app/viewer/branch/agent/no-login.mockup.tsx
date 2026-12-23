import { defineScreen } from "@mokly/mokly";

import { AgentNoLoginScreen } from "../../../../../screens/product/viewer/agent-wait-screens";

export default defineScreen({
  title: "Agent · No login",
  description:
    "Agent — no login can run Cal's next turn: he has no login of his own, the workspace has none, and his trial credit is used. Connect Claude opens his Agents pane.",
  tags: ["product", "canvas", "viewer", "agent", "no-login"],
  render: (_props, { viewport }) => <AgentNoLoginScreen viewport={viewport} />,
});
