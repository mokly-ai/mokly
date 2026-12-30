import { ApiError } from "../../api/errors";
import type { Project, Session, Workspace } from "../../api/types";
import { agentAccess } from "../../viewer/agent-access";
import { configuration } from "../data/agent-fixtures";

export type Input = Parameters<typeof agentAccess>[0];

export const session: Session = {
  user: {
    id: "reader",
    name: "Jo",
    email: "jo@example.test",
    githubConnected: true,
    githubTokenUsable: true,
  },
  workspaceIds: ["workspace"],
  csrfToken: "csrf",
};
export const project: Project = {
  id: "project",
  workspaceId: "workspace",
  name: "Project",
  slug: "project",
  workspaceSlug: "workspace",
  repository: "jo/project",
  configPath: "mokly.json",
  visibility: "public",
  requireApproval: false,
  canAdmin: false,
  canComment: true,
  publishingAllowed: true,
  automaticBuilds: false,
  repositoryConnected: true,
  defaultBranch: "main",
  buildsAvailable: false,
  canRequestBuilds: false,
  canStartAgents: true,
  agentMinutesSpent: null,
  version: 1,
};
export const workspace: Workspace = {
  id: "workspace",
  name: "Workspace",
  slug: "workspace",
  role: "member",
  plan: "free",
  githubInstallationState: "connected",
  version: 1,
};

export function access(over: Partial<Input> = {}) {
  return agentAccess({
    session,
    project,
    workspace: { status: "ready", value: workspace },
    configuration: { status: "ready", value: configuration() },
    probe: "none",
    ...over,
  });
}

export const notFound = new ApiError({
  code: "not-found",
  reason: "not-found",
  message: "Missing",
  status: 404,
  requestId: "ref",
});

export const directSession = { ...session, workspaceIds: [] };
export const directReviewer = { ...project, canStartAgents: false };
