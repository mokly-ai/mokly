import { agentBranch } from "./agent-session";
import { viewSandboxCopy } from "./view-sandbox";

/**
 * The cloud machine behind the open branch, as the drawings of its control
 * and its status show it: the three states, their words, and the facts under
 * each of them. Mockup-only; never import it into the app.
 */

/** What the branch's cloud machine does now. */
export type CloudState = "running" | "starting" | "paused";

/** One fact of the machine: its name, its value, and whether it is code. */
export interface CloudFact {
  label: string;
  value: string;
  code?: boolean;
}

/** The setup step that runs in the drawing of a start: the install. */
const installing = 1;

export const cloudCopy = {
  title: "Cloud machine",
  states: { running: "Running", starting: "Starting", paused: "Paused" },
  running: [
    { label: "Showing", value: "Live screens" },
    { label: "Pauses", value: "After 10 min idle" },
  ],
  paused: [
    { label: "Showing", value: "Published screens" },
    { label: "Commit", value: agentBranch.publication.sha, code: true },
  ],
  /** The start's steps, as the stage's start card names them. */
  steps: viewSandboxCopy.steps.map((label, index) => ({
    label,
    state:
      index < installing
        ? "done"
        : index === installing
          ? "running"
          : "waiting",
  })),
  /** The state of each step, which only assistive technology hears. */
  stepStates: { done: "Done", running: "Running", waiting: "Waiting" },
  /** How a paused machine starts again, for a reader who can send. */
  wake: "Send Claude a message to start it again.",
} as const satisfies {
  title: string;
  states: Record<CloudState, string>;
  running: readonly CloudFact[];
  paused: readonly CloudFact[];
  steps: readonly { label: string; state: "done" | "running" | "waiting" }[];
  stepStates: Record<"done" | "running" | "waiting", string>;
  wake: string;
};
