import type { Page } from "@playwright/test";

import type { Session } from "../../api/types";
import type { AgentBranch } from "../../data/agent-branches";
import type { StartBranch } from "../../viewer/panels/start-from";
import { agentBranch, agentSession } from "../data/agent-fixtures";
import { apiOrigin } from "../origins";

import { routeAgent } from "./agent-routes";
import type { AgentDouble, StartDouble } from "./agent-routes";

/*
 * The agent routes that the New branch specs answer: the shown branch's agent
 * branch, which the pill and the + follow, and the dialog's proposed name,
 * start branches and start.
 */

/** A time this many minutes before the test runs, as a commit date. */
export function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

/** The reader's account, whose ID the start's session names as its starter. */
export async function reader(
  page: Page,
): Promise<{ id: string; name: string }> {
  const answer = await page.request.get(apiOrigin + "/v1/session");
  const session = (await answer.json()) as Session;
  return { id: session.user.id, name: session.user.name };
}

/**
 * Answer the agent routes of a reader on `shown`, an agent branch that runs
 * live, whose New branch dialog lists `branches` and whose start makes
 * `octocat/lisbon-7k2q`. The shown branch is an agent branch, so the Agent
 * tab's draft reads no start branches of its own.
 */
export async function startDouble(
  page: Page,
  projectId: string,
  shown: string,
  branches: StartBranch[],
): Promise<{ double: AgentDouble; start: StartDouble }> {
  const me = await reader(page);
  const branch: AgentBranch = agentBranch({
    id: "agent-branch",
    projectId,
    name: shown,
    onGitHub: true,
    sandbox: {
      state: "running",
      step: null,
      link: { id: "l", online: true, serve: "ready" },
    },
  });
  const made = agentBranch({
    id: "made",
    projectId,
    name: "octocat/lisbon-7k2q",
    startBranch: "feature/cards",
    creator: me,
  });
  const start: StartDouble = {
    suggestion: "octocat/lisbon-7k2q",
    branches,
    searches: [],
    created: {
      branch: made,
      session: agentSession({
        id: "made-session",
        projectId,
        agentBranchId: made.id,
        branch: made.name,
        starter: me,
      }),
    },
    bodies: [],
  };
  // The pill finds the shown branch's agent branch through its sessions.
  const double: AgentDouble = {
    branch,
    sessions: [
      agentSession({
        id: "live-session",
        projectId,
        agentBranchId: branch.id,
        branch: branch.name,
        starter: me,
      }),
    ],
    events: {},
    tokenUsable: true,
    pullRequest: { number: 5, state: "open", url: "https://github.com/x/5" },
    readerReports: 0,
    sent: [],
    start,
  };
  await routeAgent(page, projectId, double);
  return { double, start };
}
