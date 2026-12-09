import type { AgentBranch, Branch } from "../api/types";

type AgentStageSource =
  | { kind: "live" }
  | { kind: "publication"; publicationId: string }
  | { kind: "unpublished" };

export function agentStageSource(
  branch: AgentBranch,
  rows: readonly Branch[],
): AgentStageSource {
  const { state, link } = branch.sandbox;
  if (
    (state === "starting" || state === "running") &&
    link?.online &&
    link.serve === "ready"
  ) {
    return { kind: "live" };
  }
  const ready = (name: string) =>
    rows.find((row) => row.name === name)?.latestPublicationId;
  const publicationId = ready(branch.name) ?? ready(branch.startBranch);
  return publicationId === undefined || publicationId === null
    ? { kind: "unpublished" }
    : { kind: "publication", publicationId };
}
