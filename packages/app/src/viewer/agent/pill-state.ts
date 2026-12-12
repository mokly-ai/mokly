import type { IconName } from "../../components/icons";

/**
 * What the pill says of an agent branch's stage in place of a publication's
 * state: its live screens, its start, or nothing new while its sandbox is
 * paused or lost. The decision that chooses the stage gives it, in
 * `agent-stage.ts`.
 */
export type SandboxState = "live" | "starting" | "paused";

/** The status tone of each sandbox state, in the pill's mark and a row's dot. */
export const sandboxTones = {
  live: "success",
  starting: "neutral",
  paused: "neutral",
} as const satisfies Record<SandboxState, "neutral" | "success">;

/**
 * The pill's mark of each sandbox state: the mark of the publication state
 * with the same meaning and tone. Live shows screens as Ready does, Starting
 * waits as Publishing does, and Paused shows nothing new as none does.
 */
export const sandboxMarks = {
  live: "ready",
  starting: "pending",
  paused: "absent",
} as const satisfies Record<SandboxState, IconName>;

/** What the pill says of each sandbox state. */
export const sandboxWords = {
  live: "Live",
  starting: "Starting",
  paused: "Paused",
} as const satisfies Record<SandboxState, string>;
