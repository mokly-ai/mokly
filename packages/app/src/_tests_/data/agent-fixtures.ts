import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import type { Middleware } from "openapi-fetch";

import { api, setCsrfToken } from "../../api/client";
import type { Configuration } from "../../api/types";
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
    adopted: false,
    creator: actor,
    createdAt,
    commits: 0,
    onGitHub: false,
    pullRequest: null,
    sandbox: { state: "starting", step: "cloning", link: null },
    ...over,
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
    attachments: [],
    context: null,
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
    google: false,
    previewPassword: null,
    signUps: true,
    agentMessages: true,
    notice: null,
    ...over,
  };
}

/**
 * An answer from an older API, which has none of the operator's fields: the
 * app can read one during a deploy, or after the API rolls back.
 */
export function olderConfiguration(): Configuration {
  const answer: Partial<Configuration> = configuration();
  delete answer.signUps;
  delete answer.agentMessages;
  delete answer.notice;
  return answer as Configuration;
}

/** What a deployment that runs branch sandboxes says of agent discovery. */
export function agentsOn(): DiscoveryAnswer {
  return discoveryAnswer({ status: "ready", value: configuration() }, true);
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
