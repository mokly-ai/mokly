import { defineScreen } from "@mokly/mokly";

import {
  NewThreadFilesScreen,
  NewThreadNoTextScreen,
  NewThreadTooLargeScreen,
  NewThreadUploadFailedScreen,
  NewThreadUploadingScreen,
} from "../../../../../../screens/product/viewer/new-thread-attachments";

/** The named screen component that each state draws. */
const screens = {
  default: NewThreadFilesScreen,
  uploading: NewThreadUploadingScreen,
  failed: NewThreadUploadFailedScreen,
  "too-large": NewThreadTooLargeScreen,
  "no-text": NewThreadNoTextScreen,
};

export default defineScreen({
  title: "New thread · Attachments",
  description:
    "New thread — Cal pressed the attach clip in the box's foot, and the device's file picker gave a screenshot of the hero in dark and the browser's console log. A chip for each file stands over his first message, as in the Agent tab's composer. Both files uploaded, so Create thread is ready, and the files go with the first message.",
  tags: ["product", "canvas", "viewer", "threads", "attach"],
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
      title: "New thread · Attachments · Uploading",
      description:
        "New thread — the console log still uploads. A ring over its tile shows the progress, and Create thread waits, disabled, until the upload ends.",
      tags: ["product", "canvas", "viewer", "threads", "uploading"],
      props: { state: "uploading" },
    },
    {
      slug: "failed",
      title: "New thread · Attachments · Upload failed",
      description:
        "New thread — the console log's upload failed. Its chip says Upload failed, with Try again and Remove, and Create thread waits until the file uploads or Cal removes it.",
      tags: ["product", "canvas", "viewer", "threads", "error"],
      props: { state: "failed" },
    },
    {
      slug: "too-large",
      title: "New thread · Attachments · File too large",
      description:
        "New thread — the box refused a screen recording of 212 MB before any upload. Its chip says Larger than 64 MB, with Remove only, and Create thread waits until Cal removes it.",
      tags: ["product", "canvas", "viewer", "threads", "error"],
      props: { state: "too-large" },
    },
    {
      slug: "no-text",
      title: "New thread · Attachments · No message",
      description:
        "New thread — both files uploaded, but the field is blank. The first message needs text, so Create thread stays disabled, also with a title.",
      tags: ["product", "canvas", "viewer", "threads", "empty"],
      props: { state: "no-text" },
    },
  ],
});
