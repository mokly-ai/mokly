import type { AgentBranch, AgentSessionPage } from "../../api/types";

export function agentBranch(over: Partial<AgentBranch> = {}): AgentBranch {
  return {
    id: "agent-branch",
    projectId: "project",
    name: "agent/topic",
    startBranch: "main",
    adopted: false,
    creator: { id: "agent-owner", name: "Agent owner" },
    createdAt: "2026-12-01T00:00:00Z",
    commits: 0,
    onGitHub: false,
    pullRequest: null,
    sandbox: { state: "running", step: null, link: null },
    ...over,
  };
}

export function agentSession(
  branch: AgentBranch,
  id: string,
): AgentSessionPage["items"][number] {
  return {
    id,
    projectId: branch.projectId,
    agentBranchId: branch.id,
    branch: branch.name,
    title: null,
    agent: "claude",
    starter: branch.creator,
    createdAt: branch.createdAt,
    lastSequence: 0,
    hidden: false,
    activity: "idle",
    credits: null,
  };
}
