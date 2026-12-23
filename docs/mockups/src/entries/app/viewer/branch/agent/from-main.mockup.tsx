import { defineScreen } from "@mokly/mokly";

import { AgentFromMainScreen } from "../../../../../screens/product/viewer/agent-screens";

export default defineScreen({
  title: "Agent · From main",
  description:
    "Agent — Cal's agent branch after a finished turn, started from main. 1 commit and Open pull request sit beside From main on the phone and below it in the default desktop panel.",
  tags: ["product", "canvas", "viewer", "agent"],
  render: (_props, { viewport }) => <AgentFromMainScreen viewport={viewport} />,
});
