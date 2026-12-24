import { defineScreen } from "@mokly/mokly";

import { AgentPullRequestOpeningScreen } from "../../../../../../screens/product/viewer/agent-pull-request-screens";

export default defineScreen({
  title: "Agent · Open pull request · Opening",
  description:
    "Agent — Cal pressed Open pull request, and its request runs. The button keeps its place with Opening… and the spinner, and refuses a second press until the answer comes.",
  tags: ["product", "canvas", "viewer", "agent", "opening"],
  render: (_props, { viewport }) => (
    <AgentPullRequestOpeningScreen viewport={viewport} />
  ),
});
