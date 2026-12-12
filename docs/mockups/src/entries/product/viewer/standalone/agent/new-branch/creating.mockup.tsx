import { defineScreen } from "@mokly/mokly";

import { AgentNewBranchCreatingScreen } from "../../../../../../screens/product/viewer/agent-new-branch-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-new-branch.md",
  "docs/protocol/cloud/folio-chrome.md",
];

export default defineScreen({
  title: "Agent · New branch · Creating",
  description:
    "Agent — Cal pressed Create, and the branch is being made. Create keeps its place with Creating… and the spinner and refuses a second press, and the field keeps his message until the answer comes.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "creating"],
  render: (_props, { viewport }) => (
    <AgentNewBranchCreatingScreen viewport={viewport} />
  ),
});
