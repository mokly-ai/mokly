import type { AgentBranch, Publication } from "../api/types";

import { sandboxWords } from "./agent/pill-state";
import type { SandboxState } from "./agent/pill-state";
import type { AgentBranchEntry } from "./entry";
import { shortSha } from "./resolution";

type Sandbox = AgentBranch["sandbox"];

type AgentStageSource =
  | { kind: "live" }
  | { kind: "publication"; publication: Publication }
  | { kind: "unpublished" };

/** Whether serve is ready on the online link of a sandbox that starts or runs. */
function serveReady({ state, link }: Sandbox): boolean {
  return (
    (state === "starting" || state === "running") &&
    link?.online === true &&
    link.serve === "ready"
  );
}

/**
 * What the pill says of a sandbox whose screens the stage does not show:
 * Paused while it is paused or lost, and Starting otherwise.
 */
function waitingState({ state }: Sandbox): SandboxState {
  return state === "paused" || state === "lost" ? "paused" : "starting";
}

/**
 * What the pill says of an agent branch at the branch's own address, where
 * the stage shows the live screens while serve is ready: Live then, and
 * otherwise Paused or Starting. The branch selector's row of the branch says
 * it, so the row and the pill never disagree.
 */
export function sandboxState(sandbox: Sandbox): SandboxState {
  return serveReady(sandbox) ? "live" : waitingState(sandbox);
}

/**
 * Whether the link of a running sandbox is offline. It comes back within
 * about 90 seconds after a deploy or a resume, so the stage keeps what it
 * shows meanwhile. A running sandbox with no link has no online link either.
 */
function linkOffline({ state, link }: Sandbox): boolean {
  return state === "running" && link?.online !== true;
}

/**
 * The source of an agent branch's stage. The live screens show while serve
 * is ready on the online link of a sandbox that starts or runs, and they stay
 * while the link of a running sandbox is offline. Otherwise the stage shows
 * the newest ready publication of the agent branch, then of its start
 * branch. `shown` is what the stage shows now, absent on the first read.
 */
export function agentStageSource(
  branch: AgentBranch,
  shown?: AgentBranchEntry["stage"],
  agentPublication?: Publication,
  startPublication?: Publication,
): AgentStageSource {
  const { sandbox } = branch;
  if (serveReady(sandbox) || (shown?.kind === "live" && linkOffline(sandbox)))
    return { kind: "live" };
  const publication = agentPublication ?? startPublication;
  return publication === undefined
    ? { kind: "unpublished" }
    : { kind: "publication", publication };
}

/** What the stage of an agent branch says beside the screens that it shows. */
export interface AgentStageShows {
  /** What the pill says, with the short SHA that only Paused names. */
  pill: { state: SandboxState; detail: string; sha?: string };
  /** Whether the tag row adds Live: the shown screens follow the sandbox. */
  live: boolean;
  /** The start branch whose screens the stage dims under their note. */
  dimmedFrom?: string;
}

/**
 * What the pill and the stage say of the stage that `agentStageSource`
 * chose, from the same entry, so the pill says what the stage shows. Live
 * while the live screens follow the sandbox, Paused while it is paused or
 * lost, and Starting otherwise: while the sandbox starts, while serve is not
 * ready, and while the stage keeps the live screens over an offline link.
 * While the pill says Starting, the start branch's screens show dimmed.
 */
export function agentStageShows(entry: AgentBranchEntry): AgentStageShows {
  const { sandbox, startBranch } = entry.branch;
  const { stage } = entry;
  const state =
    stage.kind === "live" ? sandboxState(sandbox) : waitingState(sandbox);
  const publication =
    stage.kind === "publication" ? stage.publication : undefined;
  const sha = shortSha(publication?.headSha ?? null);
  // Only a ready publication shows screens; a failed one shows its card.
  const screensOf =
    publication?.state === "ready" ? publication.branch : undefined;
  return {
    pill:
      state === "paused" && sha
        ? { state, detail: sandboxWords[state], sha }
        : { state, detail: sandboxWords[state] },
    live: state === "live",
    ...(state === "starting" && screensOf === startBranch
      ? { dimmedFrom: startBranch }
      : {}),
  };
}
