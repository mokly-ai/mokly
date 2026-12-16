import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import type { Middleware } from "openapi-fetch";

import { api, setCsrfToken } from "../../api/client";
import type { AgentLogin, Configuration } from "../../api/types";
import type {
  AgentBranch,
  AgentBranchCreated,
} from "../../data/agent-branches";
import { discoveryAnswer } from "../../data/agent-discovery";
import type {
  AgentDiscovery,
  DiscoveryAnswer,
} from "../../data/agent-discovery";
import type { AgentWatchSchedule } from "../../data/agent-reader";
import type {
  AgentSession,
  AgentSessionEvent,
} from "../../data/agent-sessions";

const createdAt = "2026-12-09T12:00:00Z";
const actor = { id: "reader", name: "Jo" };

export function agentBranch(over: Partial<AgentBranch> = {}): AgentBranch {
  return {
    id: "made-branch",
    projectId: "project",
    name: "jo/london-1234",
    startBranch: "main",
    creator: actor,
    createdAt,
    commits: 0,
    onGitHub: false,
    pullRequest: null,
    sandbox: { state: "starting", step: "cloning", link: null },
    ...over,
  };
}

/** A login of one agent: a Claude subscription, or a Codex API key. */
export function agentLogin(
  state: AgentLogin["state"],
  agent: AgentLogin["agent"] = "claude",
): AgentLogin {
  return {
    agent,
    kind: agent === "claude" ? "subscription" : "api-key",
    state,
  };
}

export function agentSession(over: Partial<AgentSession> = {}): AgentSession {
  const branch = agentBranch();
  return {
    id: "session-1",
    projectId: branch.projectId,
    agentBranchId: branch.id,
    branch: branch.name,
    title: null,
    agent: "claude",
    starter: actor,
    createdAt,
    lastSequence: 1,
    hidden: false,
    activity: "idle",
    credits: null,
    ...over,
  };
}

export function agentStart(): AgentBranchCreated {
  return { branch: agentBranch(), session: agentSession() };
}

export function agentMessage(sequence: number): AgentSessionEvent {
  return {
    kind: "message",
    sequence,
    createdAt,
    actor,
    messageId: `message-${sequence}`,
    body: `Message ${sequence}`,
  };
}

export function configuration(
  over: Partial<Configuration> = {},
): Configuration {
  return {
    agentLogins: true,
    branchSandboxes: true,
    billing: false,
    github: true,
    previewPassword: null,
    ...over,
  };
}

/** What a deployment that runs branch sandboxes says of agent discovery. */
export function agentsOn(): DiscoveryAnswer {
  return discoveryAnswer({ status: "ready", value: configuration() });
}

/** The leave to look for agent branches that such a deployment gives. */
export function discoveryLeave(): AgentDiscovery {
  const answer = agentsOn();
  assert.equal(answer.kind, "on");
  return answer.discovery;
}

/** Answer API calls before fetch and record exactly what the client prepared. */
export function agentRequests(t: TestContext, ...answers: Response[]) {
  const requests: Request[] = [];
  const mock: Middleware = {
    onRequest({ request }) {
      requests.push(request);
      return answers.shift() ?? new Response(null, { status: 500 });
    },
  };
  api.use(mock);
  setCsrfToken("test-token");
  t.after(() => {
    api.eject(mock);
    setCsrfToken("");
  });
  return requests;
}

/**
 * Answer the page's configuration read with `answer`, ahead of the answers
 * that `agentRequests` gives, which then hold only the screen's own reads.
 * Call it before `agentRequests`.
 */
export function answerConfiguration(
  t: TestContext,
  answer: Configuration,
): void {
  const mock: Middleware = {
    onRequest({ schemaPath }) {
      return schemaPath === "/v1/configuration"
        ? Response.json(answer)
        : undefined;
    },
  };
  api.use(mock);
  t.after(() => api.eject(mock));
}

/** A browser tab double: a visibility change passes listeners a real Event. */
export function agentSchedule(initiallyVisible = true) {
  let visible = initiallyVisible;
  const tab = new EventTarget();
  const intervals = new Map<() => void, number>();
  const schedule: AgentWatchSchedule = {
    visible: () => visible,
    every(run, interval) {
      intervals.set(run, interval);
      return () => {
        intervals.delete(run);
      };
    },
    onVisibilityChange(change) {
      tab.addEventListener("visibilitychange", change);
      return () => tab.removeEventListener("visibilitychange", change);
    },
  };
  return {
    schedule,
    intervals: () => [...intervals.values()].sort((a, b) => a - b),
    tick(ms: number) {
      for (const [run, interval] of [...intervals]) {
        if (interval === ms) run();
      }
    },
    show(next: boolean) {
      visible = next;
      tab.dispatchEvent(new Event("visibilitychange"));
    },
  };
}
