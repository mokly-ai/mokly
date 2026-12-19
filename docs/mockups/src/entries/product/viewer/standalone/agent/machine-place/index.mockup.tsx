import { defineScreen } from "@mokly/mokly";

import { MachinePlaceScreen } from "../../../../../../screens/product/viewer/machine-place-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Machine place · Before connect",
  description:
    "Review of decision 1, where a member's connected machine shows in the viewer. This drawing is today: the agent branch feature/pricing-cards with its Mokly sandbox, where Alex runs a session and Cal reads it. Cal then runs mokly connect on his own sandbox, cal-e2b-dev, whose checkout is on this branch. Options A, B and C beside it each draw where the viewer puts that machine.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "machine-place"],
  render: (_props, { viewport }) => <MachinePlaceScreen viewport={viewport} />,
});
