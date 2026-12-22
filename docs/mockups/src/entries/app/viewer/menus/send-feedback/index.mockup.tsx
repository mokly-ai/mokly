import { defineScreen } from "@mokly/mokly";

import {
  FeedbackBlankScreen,
  FeedbackLimitScreen,
  FeedbackRefusedScreen,
  FeedbackScreen,
  FeedbackSendingScreen,
} from "../../../../../screens/product/viewer/feedback-screens";

/** The named screen component that each state draws. */
const screens = {
  default: FeedbackScreen,
  blank: FeedbackBlankScreen,
  refused: FeedbackRefusedScreen,
  sending: FeedbackSendingScreen,
  limit: FeedbackLimitScreen,
};

export default defineScreen({
  title: "Send feedback",
  description:
    "Send feedback — the command palette's row opened the dialog over the viewer. Cal wrote a message and attached a screenshot and a console log. Send emails the message with its files to the Mokly team.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/feedback.md",
    "docs/protocol/cloud/viewer-chrome-palette.md",
  ],
  tags: ["product", "canvas", "viewer", "feedback"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "blank", "refused", "sending", "limit"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "blank",
      title: "Send feedback · Blank",
      description:
        "Send feedback — the dialog as it opens. The field is blank, so Send is disabled.",
      tags: ["product", "canvas", "viewer", "empty"],
      props: { state: "blank" },
    },
    {
      slug: "refused",
      title: "Send feedback · Refused file",
      description:
        "Send feedback — the dialog refused a screen recording, because feedback takes only images, text, Markdown and zip files. Send waits until Cal removes it.",
      tags: ["product", "canvas", "viewer", "error"],
      props: { state: "refused" },
    },
    {
      slug: "sending",
      title: "Send feedback · Sending",
      description:
        "Send feedback — the send runs. Send says its working word, and the field keeps the message, disabled.",
      tags: ["product", "canvas", "viewer", "loading"],
      props: { state: "sending" },
    },
    {
      slug: "limit",
      title: "Send feedback · Daily limit",
      description:
        "Send feedback — Cal sent 30 messages in one day. The cause says when he can send again, and the dialog keeps the message and its files.",
      tags: ["product", "canvas", "viewer", "error"],
      props: { state: "limit" },
    },
  ],
});
