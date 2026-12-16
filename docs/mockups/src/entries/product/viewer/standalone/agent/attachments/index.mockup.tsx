import { defineScreen } from "@mokly/mokly";

import {
  AgentAttachmentsFailedScreen,
  AgentAttachmentsNoTextScreen,
  AgentAttachmentsScreen,
  AgentAttachmentsTooLargeScreen,
  AgentAttachmentsUploadingScreen,
} from "../../../../../../screens/product/viewer/agent-attachment-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentAttachmentsScreen,
  uploading: AgentAttachmentsUploadingScreen,
  failed: AgentAttachmentsFailedScreen,
  "too-large": AgentAttachmentsTooLargeScreen,
  "no-text": AgentAttachmentsNoTextScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Agent · Attachments",
  description:
    "Agent — Cal pressed the attach clip of his composer, and the device's file picker gave a screenshot of the hero in dark and the browser's console log. A chip for each file stands over his message: the screenshot with its thumbnail, the log with its kind icon, each with its size and Remove. Both files uploaded at once, so Send is ready.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "attach"],
  useCasePaths: ["flows/product-agent"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: {
        enum: ["default", "uploading", "failed", "too-large", "no-text"],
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
      slug: "uploading",
      title: "Agent · Attachments · Uploading",
      description:
        "Agent — the console log still uploads while Cal types. A ring over its tile shows the progress, and Send waits, disabled, until the upload ends.",
      tags: ["product", "canvas", "viewer", "agent", "uploading"],
      props: { state: "uploading" },
    },
    {
      slug: "failed",
      title: "Agent · Attachments · Upload failed",
      description:
        "Agent — the console log's upload failed. Its chip says Upload failed in place of its size, with Try again and Remove, and holds Send until the file uploads or Cal removes it.",
      tags: ["product", "canvas", "viewer", "agent", "error"],
      props: { state: "failed" },
    },
    {
      slug: "too-large",
      title: "Agent · Attachments · File too large",
      description:
        "Agent — Cal also picked a screen recording of 212 MB. The composer refused it before any upload, and its chip says Larger than 64 MB, with Remove only. The chip holds Send until Cal removes it.",
      tags: ["product", "canvas", "viewer", "agent", "error"],
      props: { state: "too-large" },
    },
    {
      slug: "no-text",
      title: "Agent · Attachments · No message",
      description:
        "Agent — both files uploaded, but the field is blank. A message needs text, so Send stays disabled, with the chips or without them.",
      tags: ["product", "canvas", "viewer", "agent", "empty"],
      props: { state: "no-text" },
    },
  ],
});
