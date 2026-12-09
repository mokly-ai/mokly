import type { Page, Route } from "@playwright/test";

import type { ApiReason } from "../../api/reasons";
import type { Project, Session } from "../../api/types";
import type {
  AgentBranch,
  AgentBranchPullRequest,
} from "../../data/agent-branches";
import type { AgentSession } from "../../data/agent-sessions";
import { liveProjectUrl } from "../../data/live-client";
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
    (url) => below(url, projectId)?.[0]?.startsWith("agent-") === true,
    (route) => {
      const path = below(new URL(route.request().url()), projectId) ?? [];
      return agentAnswer(double, route, path);
    },
  );
}
