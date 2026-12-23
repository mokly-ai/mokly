import { defineScreen } from "@mokly/mokly";

import { AgentPullRequestFailedScreen } from "../../../../../../screens/product/viewer/agent-pull-request-screens";

export default defineScreen({
  title: "Agent · Open pull request · Failed",
  description:
    "Agent — GitHub was unavailable at the press. The cause says so, and Open pull request reads Try again.",
  tags: ["product", "canvas", "viewer", "agent", "failed"],
  render: (_props, { viewport }) => (
    <AgentPullRequestFailedScreen viewport={viewport} />
  ),
});
