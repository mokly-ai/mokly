import { useEffect, useState } from "react";

import type {
  Configuration,
  Project,
  Session,
  Workspace,
} from "../../api/types";
import type { AgentBranchCreated } from "../../data/agent-branches";
import type { AgentTab } from "../../data/agent-follow-state";
import { useAgentBranchWatch } from "../../data/use-agent-branch-watch";
import type { Resource } from "../../data/use-resource";
import { useViewerConfiguration } from "../../data/viewer-configuration";
import {
  agentAccess,
  followsAgentBranch,
  needsProbe,
  probeAnswer,
} from "../agent-access";
import type { AgentAccess } from "../agent-access";

/**
 * The access rule and the one follow of the shown agent branch. On a public
 * project whose reads prove no member access, the follow's first read, the
 * member-only session list of the shown branch, probes it: while it reads,
 * the tab and the + stay hidden, an answer gives the read-only tab and keeps
 * the follow for the reader report, and a refusal ends the follow.
 */
export function useAgentFollow(input: {
  session: Session;
  project: Project;
  workspace: Resource<Workspace>;
  /** The branch that the viewer shows, if any. */
  branch: string | undefined;
  tab: AgentTab;
  initial: AgentBranchCreated | undefined;
}): {
  access: AgentAccess;
  configuration: Resource<Configuration>;
  watch: ReturnType<typeof useAgentBranchWatch>;
} {
  const { session, project, branch } = input;
  const configuration = useViewerConfiguration().state;
  const reads = { session, project, configuration };
  const probeKey = JSON.stringify([project.id, branch ?? null]);
  const [refused, setRefused] = useState<string>();
  const probing =
    branch !== undefined &&
    refused !== probeKey &&
    needsProbe(session, project) &&
    followsAgentBranch({ ...reads, probe: "pending" });
  const unprobed = agentAccess({
    ...reads,
    workspace: input.workspace,
    probe: "none",
  });
  // The reader report follows the branch for every member, the tab only
  // with access.
  const follows =
    probing ||
    unprobed.kind !== "hidden" ||
    followsAgentBranch({ ...reads, probe: "none" });
  const watch = useAgentBranchWatch({
    projectId: project.id,
    branchName: follows ? branch : undefined,
    tab: input.tab,
    initial: input.initial,
  });
  const probe = probing ? probeAnswer(watch.state) : "none";

  useEffect(() => {
    if (probing && probe === "none") setRefused(probeKey);
  }, [probing, probe, probeKey]);

  return {
    access: probing
      ? agentAccess({ ...reads, workspace: input.workspace, probe })
      : unprobed,
    configuration,
    watch,
  };
}
