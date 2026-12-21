import { defineScreen } from "@mokly/mokly";

import {
  AgentAttachedDroppedScreen,
  AgentAttachedPreviewScreen,
  AgentAttachedReaderScreen,
  AgentAttachedScreen,
  AgentAttachedUnloadedScreen,
} from "../../../../../screens/product/viewer/agent-attached-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentAttachedScreen,
  reader: AgentAttachedReaderScreen,
  unloaded: AgentAttachedUnloadedScreen,
  dropped: AgentAttachedDroppedScreen,
  preview: AgentAttachedPreviewScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Agent · Sent attachments",
  description:
    "Agent — Cal's later message with the screenshot and the console log, after its turn. A chip for each file stands under the message with its name and size: the screenshot's thumbnail opens the picture larger, and the log's chip opens nothing. Claude read both files and pushed a second commit.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "attach"],
  useCasePaths: ["app/flows/agent"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: {
        enum: ["default", "reader", "unloaded", "dropped", "preview"],
      },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "reader",
      title: "Agent · Sent attachments · Reviewer",
      description:
        "Agent — Sam, a reviewer, reads Cal's session. He sees the same chips under the message, and the line that names Cal stands in the composer's place. In the product the screenshot's chip opens the picture for him too; no drawing shows his picture view, so here the chip leads nowhere.",
      tags: ["product", "canvas", "viewer", "agent", "reader"],
      props: { state: "reader" },
    },
    {
      slug: "unloaded",
      title: "Agent · Sent attachments · Thumbnail unavailable",
      description:
        "Agent — the screenshot's thumbnail could not load. Its chip keeps the name and the size with the icon of a missing picture, and opens nothing.",
      tags: ["product", "canvas", "viewer", "agent", "error"],
      props: { state: "unloaded" },
    },
    {
      slug: "dropped",
      title: "Agent · Sent attachments · Dropped message",
      description:
        "Agent — Cal sent a message with a screenshot while the first turn ran, then pressed Stop. The Stop dropped the waiting message, so it never ran and Claude never got the screenshot. The message keeps its chip above the stop line.",
      tags: ["product", "canvas", "viewer", "agent", "stopped"],
      props: { state: "dropped" },
    },
    {
      slug: "preview",
      title: "Agent · Sent attachments · Picture",
      description:
        "Agent — Cal pressed the screenshot's chip. The picture opens larger in a dialog over the viewer, named by the file with its size beside it, with Close. On a phone the dialog is a sheet.",
      tags: ["product", "canvas", "viewer", "agent", "picture"],
      props: { state: "preview" },
    },
  ],
});
