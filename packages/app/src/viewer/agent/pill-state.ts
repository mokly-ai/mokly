/**
 * What the pill says of an agent branch's stage in place of a publication's
 * state: its live screens, its start, or nothing new while its sandbox is
 * paused or lost. The decision that chooses the stage gives it, in
 * `agent-stage.ts`.
 */
export type SandboxState = "live" | "starting" | "paused";

/** The status tone of each sandbox state, in the pill's dot. */
export const sandboxTones = {
  live: "success",
  starting: "neutral",
  paused: "neutral",
} as const satisfies Record<SandboxState, "neutral" | "success">;

/** What the pill says of each sandbox state. */
export const sandboxWords = {
  live: "Live",
  starting: "Starting",
  paused: "Paused",
} as const satisfies Record<SandboxState, string>;
