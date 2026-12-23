import { defineScreen } from "@mokly/mokly";

import { AgentAttachmentsPasteScreen } from "../../../../../../screens/product/viewer/agent-attachment-screens";

export default defineScreen({
  title: "Agent · Attachments · Pasted",
  description:
    "Agent — Cal pasted a stack trace of more than 40 lines, which became the attachment Pasted text.txt, and then a screenshot from his clipboard, which became Pasted image.png. His own words stay in the field.",
  tags: ["product", "canvas", "viewer", "agent", "paste"],
  render: (_props, { viewport }) => (
    <AgentAttachmentsPasteScreen viewport={viewport} />
  ),
});
