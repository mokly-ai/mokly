import type { AgentBranch, Publication } from "../api/types";

import type { AgentBranchEntry } from "./entry";
import type { PillStatus } from "./pill";
import { shortSha } from "./resolution";

type Sandbox = AgentBranch["sandbox"];

type AgentStageSource =
  | { kind: "live" }
  | Extract<AgentBranchEntry["stage"], { kind: "publication" }>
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
 * the ready target of the agent branch, then of its start branch. `shown`
 * is what the stage shows now, absent on the first read.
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
  if (!publication) return { kind: "unpublished" };
  const name = agentPublication ? branch.name : branch.startBranch;
  return {
    kind: "publication",
    publication,
    ...(publication.branch === name
      ? {}
      : { reference: { kind: "branch", name } }),
  };
}

/** What the stage of an agent branch says beside the screens that it shows. */
export interface AgentStageShows {
  /** What the pill shows: the short SHA of a publication on the stage. */
  pill: PillStatus;
  /** The start branch whose screens the stage dims under their note. */
  dimmedFrom?: string;
}

/**
 * What the pill and the stage say of the stage that `agentStageSource`
 * chose, from the same entry, so the pill shows what the stage shows. The pill
 * names the short SHA of a publication on the stage, and none for the live
 * screens, which have no commit of their own. While the sandbox starts,
 * resumes or starts again, and no live screens follow it, the start branch's
 * screens show dimmed.
 */
export function agentStageShows(entry: AgentBranchEntry): AgentStageShows {
  const { sandbox, startBranch } = entry.branch;
  const { stage } = entry;
  const live = stage.kind === "live" && serveReady(sandbox);
  const waiting = sandbox.state !== "paused" && sandbox.state !== "lost";
  const publication =
    stage.kind === "publication" ? stage.publication : undefined;
  const sha = shortSha(publication?.headSha ?? null);
  // Only a ready publication shows screens; a failed one shows its card.
  const screensOf =
    stage.kind === "publication" && publication?.state === "ready"
      ? stage.reference?.kind === "branch"
        ? stage.reference.name
        : publication.branch
      : undefined;
  return {
    pill: sha ? { sha } : {},
    ...(!live && waiting && screensOf === startBranch
      ? { dimmedFrom: startBranch }
      : {}),
  };
}
