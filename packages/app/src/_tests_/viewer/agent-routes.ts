import type { Page, Route } from "@playwright/test";

import type { ApiReason } from "../../api/reasons";
import type { Project, Session } from "../../api/types";
import type {
  AgentBranch,
  AgentBranchCreated,
  AgentBranchPullRequest,
} from "../../data/agent-branches";
import type { AgentFileDiff, AgentSession } from "../../data/agent-sessions";
import { liveProjectUrl } from "../../data/live-client";
import { defaultPageSize } from "../../data/publications";
import type { StartBranch } from "../../viewer/panels/start-from";
import { failureFor } from "../failures";
import { apiOrigin } from "../origins";

/**
 * The agent routes of one project, answered from a double. The suite's API
 * runs no branch sandbox, so the agent branch, its sessions and their events
 * come from here, and the session, the configuration and the project reads
 * are patched so that the reader has the Agent tab. The events may hold the
 * kinds of a turn that the turns milestone adds, as the API will send them.
 */
export interface AgentDouble {
  branch: AgentBranch;
  sessions: AgentSession[];
  events: Record<string, Record<string, unknown>[]>;
  /** Whether Mokly can use the reader's GitHub token. */
  tokenUsable: boolean;
  /** The refusal of the next message, as its reason and its data. */
  refuseSend?: { reason: ApiReason; data?: unknown };
  pullRequest: AgentBranchPullRequest;
  readerReports: number;
  sent: string[];
  /** What the New branch dialog reads and starts, where a test opens it. */
  start?: StartDouble;
  /** The answer of each next diff read, oldest first: the runner's, or a refusal. */
  diffs?: (AgentFileDiff | { refusal: ApiReason })[];
  /** Each diff read that the route took, as `{turnId}/{index}`. */
  diffReads?: string[];
}

/** The New branch dialog's routes: the name, the start branches and the start. */
export interface StartDouble {
  suggestion: string;
  /** Every start branch in the route's order without a search. */
  branches: StartBranch[];
  /** Each `search` that the start branches route took, in order. */
  searches: (string | null)[];
  /** How many of the next reads of the start branches the route refuses. */
  refuseReads?: number;
  /** The answer of a start, and the refusal of the next start, if any. */
  created: AgentBranchCreated;
  refuse?: { reason: ApiReason; data?: unknown };
  /** The body of each start that the route took. */
  bodies: unknown[];
}

function envelope(reason: ApiReason, data?: unknown) {
  const { code, status } = failureFor(reason);
  return {
    status,
    contentType: "application/json",
    body: JSON.stringify({
      error: {
        code,
        reason,
        message: reason,
        request_id: "agent-refusal",
        data,
      },
    }),
  };
}

/** Patch one JSON read of the real API. */
async function patched<T>(route: Route, patch: (body: T) => T) {
  const answer = await route.fetch();
  const body = (await answer.json()) as T;
  return route.fulfill({ response: answer, json: patch(body) });
}

/** The path of one API request below the project's own segment. */
function below(url: URL, projectId: string): string[] | undefined {
  const prefix = "/v1/projects/" + projectId + "/";
  if (url.origin !== apiOrigin || !url.pathname.startsWith(prefix))
    return undefined;
  return url.pathname.slice(prefix.length).split("/");
}

function agentAnswer(double: AgentDouble, route: Route, path: string[]) {
  const request = route.request();
  const url = new URL(request.url());
  const json = (body: unknown, status = 200) =>
    route.fulfill({ status, json: body });
  const [kind, id, tail] = path;
  const start = double.start;
  if (start && kind === "start-branches") {
    const search = url.searchParams.get("search");
    start.searches.push(search);
    if (start.refuseReads) {
      start.refuseReads -= 1;
      return route.fulfill(envelope("unavailable"));
    }
    const items = start.branches.filter(
      (branch) =>
        search === null ||
        branch.name.toLowerCase().includes(search.toLowerCase()),
    );
    // As the route does, a search lists the branch whose name is exactly the
    // search text directly after the default branch.
    const exact = items.findIndex(
      (branch) => !branch.default && branch.name === search,
    );
    const firstNonDefault = items[0]?.default ? 1 : 0;
    if (exact > firstNonDefault) {
      const [branch] = items.splice(exact, 1);
      items.splice(firstNonDefault, 0, branch);
    }
    // A page holds the read's `limit` of branches, else the route's default,
    // and its cursor is the place of the next page in the list.
    const from = Number(url.searchParams.get("cursor") ?? "0");
    const to = from + Number(url.searchParams.get("limit") ?? defaultPageSize);
    return json({
      items: items.slice(from, to),
      nextCursor: to < items.length ? String(to) : null,
    });
  }
  // The project's agent branches, which the switcher lists, are the double's
  // one branch.
  if (
    kind === "agent-branches" &&
    id === undefined &&
    request.method() === "GET"
  )
    return json({ items: [double.branch], nextCursor: null });
  if (start && kind === "agent-branches" && id === "name-suggestion")
    return json({ name: start.suggestion });
  if (start && kind === "agent-branches" && id === undefined) {
    start.bodies.push(request.postDataJSON());
    const refusal = start.refuse;
    start.refuse = undefined;
    if (refusal) return route.fulfill(envelope(refusal.reason, refusal.data));
    return json(start.created, 201);
  }
  if (kind === "agent-sessions" && id === undefined) {
    const named = url.searchParams.get("branch") === double.branch.name;
    return json({ items: named ? double.sessions : [], nextCursor: null });
  }
  if (kind === "agent-sessions" && tail === "events") {
    const after = Number(url.searchParams.get("after") ?? "0");
    const items = (double.events[id ?? ""] ?? []).filter(
      (event) => Number(event.sequence) > after,
    );
    return json({ items, nextCursor: null });
  }
  if (kind === "agent-sessions" && tail === "messages") {
    const refusal = double.refuseSend;
    if (refusal) return route.fulfill(envelope(refusal.reason, refusal.data));
    const sent = request.postDataJSON() as { body: string };
    double.sent.push(sent.body);
    const events = double.events[id ?? ""] ?? [];
    const event = {
      kind: "message",
      sequence: events.length + 1,
      createdAt: new Date().toISOString(),
      actor: double.sessions[0]?.starter,
      messageId: "sent-" + events.length,
      body: sent.body,
    };
    events.push(event);
    return json(event, 201);
  }
  if (kind === "agent-sessions" && tail === "hidden") {
    // The reader's hide is a PUT and their show a DELETE, which later session
    // reads keep.
    const hidden = request.method() === "PUT";
    double.sessions = double.sessions.map((session) =>
      session.id === id ? { ...session, hidden } : session,
    );
    return route.fulfill({ status: 204 });
  }
  if (kind === "agent-sessions" && tail === "turns" && path[6] === "diff") {
    double.diffReads?.push(`${path[3]}/${path[5]}`);
    const answer = double.diffs?.shift();
    if (answer === undefined) return route.fulfill(envelope("internal-error"));
    if ("refusal" in answer) return route.fulfill(envelope(answer.refusal));
    return json(answer);
  }
  if (kind === "agent-sessions" && id !== undefined) {
    return json(double.sessions.find((session) => session.id === id));
  }
  if (kind === "agent-branches" && tail === "reader") {
    double.readerReports += 1;
    return route.fulfill({ status: 204 });
  }
  if (kind === "agent-branches" && tail === "pull-request") {
    double.branch = { ...double.branch, pullRequest: double.pullRequest };
    return json(double.pullRequest, 201);
  }
  if (kind === "agent-branches" && id === double.branch.id)
    return json(double.branch);
  return route.continue();
}

/** Answer the agent routes of one project, and give its reader the Agent tab. */
export async function routeAgent(
  page: Page,
  projectId: string,
  double: AgentDouble,
): Promise<void> {
  // The double writes nothing that a live notice would announce, so the tab
  // follows its reads through the poll of a closed socket.
  await page.routeWebSocket(
    liveProjectUrl(apiOrigin, projectId).href,
    (socket) => socket.close(),
  );
  await page.route("**/v1/configuration", (route) =>
    patched<Record<string, unknown>>(route, (body) => ({
      ...body,
      agentLogins: true,
      branchSandboxes: true,
    })),
  );
  await page.route("**/v1/session", (route) =>
    route.request().method() !== "GET"
      ? route.continue()
      : patched<Session>(route, (body) => ({
          ...body,
          user: {
            ...body.user,
            githubConnected: true,
            githubTokenUsable: double.tokenUsable,
          },
        })),
  );
  await page.route(
    (url) =>
      url.origin === apiOrigin &&
      /^\/v1\/workspaces\/by-slug\/[^/]+\/projects\/[^/]+$/.test(url.pathname),
    (route) =>
      route.request().method() !== "GET"
        ? route.continue()
        : patched<Project>(route, (body) =>
            body.id === projectId
              ? { ...body, repositoryConnected: true }
              : body,
          ),
  );
  await page.route(
    (url) =>
      url.origin === apiOrigin && url.pathname === "/v1/projects/" + projectId,
    (route) =>
      route.request().method() !== "GET"
        ? route.continue()
        : patched<Project>(route, (body) => ({
            ...body,
            repositoryConnected: true,
          })),
  );
  await page.route(
    (url) => {
      const kind = below(url, projectId)?.[0];
      return kind?.startsWith("agent-") === true || kind === "start-branches";
    },
    (route) => {
      const path = below(new URL(route.request().url()), projectId) ?? [];
      return agentAnswer(double, route, path);
    },
  );
}
