import type { CloudState } from "./cloud-machine";

/**
 * The words of the cloud machine's status, as `viewer-chrome-cloud.md` gives
 * them. The setup steps take the words of the stage's start card.
 */
export const cloudCopy = {
  title: "Cloud machine",
  states: {
    running: "Running",
    starting: "Starting",
    paused: "Paused",
  } satisfies Record<CloudState, string>,
  showing: {
    label: "Showing",
    live: "Live screens",
    published: "Published screens",
  },
  pauses: { label: "Pauses", value: "After 10 min idle" },
  commit: "Commit",
  wake: "Send Claude a message to start it again.",
} as const;
