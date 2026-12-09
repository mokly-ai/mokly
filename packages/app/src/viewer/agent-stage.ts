import type { AgentBranch, Publication } from "../api/types";

type AgentStageSource =
  | { kind: "live" }
  | { kind: "publication"; publication: Publication }
  | { kind: "unpublished" };

export function agentStageSource(
  branch: AgentBranch,
  agentPublication?: Publication,
  startPublication?: Publication,
): AgentStageSource {
  const { state, link } = branch.sandbox;
  if (
    (state === "starting" || state === "running") &&
    link?.online &&
    link.serve === "ready"
  ) {
    return { kind: "live" };
  }
  const publication = agentPublication ?? startPublication;
  return publication === undefined
    ? { kind: "unpublished" }
    : { kind: "publication", publication };
}
