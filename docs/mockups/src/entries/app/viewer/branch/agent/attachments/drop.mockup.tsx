import { defineScreen } from "@mokly/mokly";

import { AgentAttachmentsDropScreen } from "../../../../../../screens/product/viewer/agent-attachment-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
];

export default defineScreen({
  title: "Agent · Attachments · Drop files",
  description:
    "Agent — Cal drags files from his desktop over the composer. The drop zone covers the field and the foot until he drops them, and each dropped file then shows as a chip over the field.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "drop"],
  render: (_props, { viewport }) => (
    <AgentAttachmentsDropScreen viewport={viewport} />
  ),
});
