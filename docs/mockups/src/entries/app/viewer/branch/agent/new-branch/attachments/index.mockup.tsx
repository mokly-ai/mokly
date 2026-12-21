import { defineScreen } from "@mokly/mokly";

import {
  AgentNewBranchAttachmentsScreen,
  AgentNewBranchNoTextScreen,
  AgentNewBranchTooLargeScreen,
  AgentNewBranchUploadFailedScreen,
  AgentNewBranchUploadingScreen,
} from "../../../../../../../screens/product/viewer/agent-new-branch-attachments";

/** The named screen component that each state draws. */
const screens = {
  default: AgentNewBranchAttachmentsScreen,
  uploading: AgentNewBranchUploadingScreen,
  failed: AgentNewBranchUploadFailedScreen,
  "too-large": AgentNewBranchTooLargeScreen,
  "no-text": AgentNewBranchNoTextScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-new-branch.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Agent · New branch · Attachments",
  description:
    "Agent — Cal pressed the attach clip in the dialog's foot, and the device's file picker gave a screenshot of the hero in dark and the browser's console log. A chip for each file stands over his first message, as in the Agent tab's composer. Both files uploaded, so Create is ready, and the files go with the first message to the new branch's sandbox.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "attach"],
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
      title: "Agent · New branch · Attachments · Uploading",
      description:
        "Agent — the console log still uploads. A ring over its tile shows the progress, and Create waits, disabled, until the upload ends.",
      tags: ["product", "canvas", "viewer", "agent", "uploading"],
      props: { state: "uploading" },
    },
    {
      slug: "failed",
      title: "Agent · New branch · Attachments · Upload failed",
      description:
        "Agent — the console log's upload failed. Its chip says Upload failed, with Try again and Remove, and Create waits until the file uploads or Cal removes it.",
      tags: ["product", "canvas", "viewer", "agent", "error"],
      props: { state: "failed" },
    },
    {
      slug: "too-large",
      title: "Agent · New branch · Attachments · File too large",
      description:
        "Agent — the dialog refused a screen recording of 212 MB before any upload. Its chip says Larger than 64 MB, with Remove only, and Create waits until Cal removes it.",
      tags: ["product", "canvas", "viewer", "agent", "error"],
      props: { state: "too-large" },
    },
    {
      slug: "no-text",
      title: "Agent · New branch · Attachments · No message",
      description:
        "Agent — both files uploaded, but the field is blank. The first message needs text, so Create stays disabled.",
      tags: ["product", "canvas", "viewer", "agent", "empty"],
      props: { state: "no-text" },
    },
  ],
});
