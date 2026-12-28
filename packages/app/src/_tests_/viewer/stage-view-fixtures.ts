import type { Project } from "../../api/types";

export const project: Project = {
  id: "project",
  workspaceId: "workspace",
  workspaceSlug: "workspace",
  name: "Private project",
  slug: "private-project",
  repository: "mokly-ai/private",
  configPath: "mokly.config.json",
  visibility: "private",
  requireApproval: false,
  canAdmin: true,
  canComment: true,
  publishingAllowed: false,
  automaticBuilds: false,
  repositoryConnected: false,
  defaultBranch: "main",
  buildsAvailable: false,
  canRequestBuilds: false,
  canStartAgents: true,
  agentMinutesSpent: null,
  version: 1,
};

export const building: Project = {
  ...project,
  publishingAllowed: true,
  repositoryConnected: true,
  buildsAvailable: true,
  canRequestBuilds: true,
};

export const reviewer: Project = {
  ...building,
  canAdmin: false,
  canRequestBuilds: false,
  canStartAgents: false,
};

export const owner = {
  status: "ready",
  value: {
    id: "workspace",
    name: "Workspace",
    slug: "workspace",
    role: "owner",
    plan: "team",
    githubInstallationState: "connected",
    version: 1,
  },
} as const;

export const branch = { kind: "branch", name: "topic" } as const;

export const pull = { kind: "pull-request", number: 4 } as const;
