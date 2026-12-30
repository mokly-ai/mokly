import type { ApiErrorData } from "../api/error-data";

export const uuid = "019a0000-0000-7000-8000-000000000001";
export const linkId = "019a0000-0000-7000-8000-000000000002";

/** A running branch with a pull request, as its read gives it. */
export const running = {
  id: uuid,
  projectId: uuid,
  name: "editor-3/amsterdam-aaaa",
  startBranch: "main",
  adopted: false,
  creator: { id: uuid, name: "Workspace member" },
  createdAt: "2026-12-03T12:00:00Z",
  commits: 3,
  onGitHub: true,
  pullRequest: {
    number: 7,
    state: "open",
    url: "https://github.com/mokly-ai/mokly/pull/7",
  },
  sandbox: { state: "running", step: null, link: null },
} as const;

/** The session that runs the branch's turn, which the reader hid. */
export const turn = {
  id: uuid,
  projectId: uuid,
  agentBranchId: uuid,
  branch: "editor-3/amsterdam-aaaa",
  title: "Fix the login page",
  agent: "claude",
  starter: { id: uuid, name: "Workspace member" },
  createdAt: "2026-12-03T12:00:00Z",
  lastSequence: 3,
  hidden: true,
  activity: "running",
  credits: null,
} as const;

/** A branch whose sandbox starts, with no pull request, and its first session. */
export const starting = {
  branch: {
    ...running,
    commits: 0,
    onGitHub: false,
    pullRequest: null,
    sandbox: { state: "starting", step: "cloning", link: null },
  },
  session: {
    ...turn,
    title: null,
    lastSequence: 1,
    hidden: false,
    activity: "waiting",
  },
} as const;

/** The data each reason carries, exactly as the generated contract types it. */
export const carried: ApiErrorData = {
  "version-conflict": { currentVersion: 2 },
  "duplicate-project": { existingProjectId: uuid },
  "plan-required": { requiredPlan: "team", feature: "private-projects" },
  "agent-login-required": { plan: "free", creditsSpent: false, resetsAt: null },
  "agent-minutes-spent": {
    plan: "free",
    resetsAt: "2027-01-01T00:00:00Z",
    minutes: 300,
  },
  "agent-sandbox-limit": {
    branches: [
      { branch: running, session: turn },
      starting,
      {
        branch: {
          ...running,
          sandbox: {
            ...running.sandbox,
            link: { id: linkId, online: true, serve: "ready" },
          },
        },
        session: turn,
      },
      {
        branch: {
          ...running,
          sandbox: {
            ...running.sandbox,
            link: { id: linkId, online: false, serve: null },
          },
        },
        session: turn,
      },
    ],
  },
  "slug-taken": { field: "slug", suggestedSlug: "mokly-team-2" },
  "slug-reserved": { field: "slug", suggestedSlug: "mokly-team-2" },
  "build-ineligible": { cause: "fork-pull-request" },
  "view-sandbox-ineligible": { cause: "closed-pull-request" },
  "build-already-active": { buildId: uuid },
  "build-already-published": { publicationId: uuid },
  "thread-branch-taken": { shortId: "k3x9q2ab", title: "Retry uploads" },
};
