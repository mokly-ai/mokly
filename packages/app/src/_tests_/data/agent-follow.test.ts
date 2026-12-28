import assert from "node:assert/strict";
import { test } from "node:test";

import { unexpectedError } from "../../api/errors";
import type {
  AgentBranch,
  AgentBranchPullRequest,
} from "../../data/agent-branches";
import { followAgentBranch } from "../../data/agent-follow";
import type { AgentFollowInput } from "../../data/agent-follow";
import type {
  AgentEventPage,
  AgentSessionPage,
} from "../../data/agent-sessions";

import {
  agentBranch,
  agentMessage,
  agentSession,
  agentStart,
} from "./agent-fixtures";

function follow(over: Partial<AgentFollowInput> = {}) {
  const { branch, session } = agentStart();
  return followAgentBranch({
    projectId: branch.projectId,
    branchName: branch.name,
    visible: () => true,
    tab: { kind: "closed" },
    reads: {
      getAgentBranch: async () => branch,
      listAgentSessions: async () => ({ items: [session], nextCursor: null }),
      listAgentSessionEvents: async () => ({ items: [], nextCursor: null }),
    },
    show: () => {},
    ...over,
  });
}

test("the follow discovers the branch with one row and the open tab reads all pages and the chosen log", async () => {
  const { branch, session } = agentStart();
  const older = agentSession({ id: "older", hidden: true });
  const calls: unknown[] = [];
  const subject = follow({
    reads: {
      getAgentBranch: async (projectId, branchId) => {
        calls.push(["branch", projectId, branchId]);
        return branch;
      },
      listAgentSessions: async (_projectId, name, query) => {
        calls.push(["sessions", name, query?.cursor, query?.limit]);
        return query?.cursor
          ? { items: [older], nextCursor: null }
          : { items: [session], nextCursor: "older-page" };
      },
      listAgentSessionEvents: async (_projectId, id, query) => {
        calls.push(["events", id, query?.after]);
        return { items: [agentMessage(1)], nextCursor: null };
      },
    },
  });

  await subject.read();
  assert.deepEqual(subject.state().branch, { status: "ready", value: branch });
  assert.deepEqual(calls, [
    ["sessions", branch.name, undefined, 1],
    ["branch", branch.projectId, branch.id],
  ]);
  assert.deepEqual(subject.state().sessions, { status: "loading" });

  subject.select({ kind: "open", sessionId: older.id });
  await subject.read();
  assert.deepEqual(calls.slice(2), [
    ["branch", branch.projectId, branch.id],
    ["sessions", branch.name, undefined, undefined],
    ["sessions", branch.name, "older-page", undefined],
    ["events", older.id, 0],
  ]);
  assert.deepEqual(subject.state().sessions, {
    status: "ready",
    value: [session, older],
  });
  assert.deepEqual(subject.state().events, {
    sessionId: older.id,
    state: { status: "ready", value: [agentMessage(1)] },
  });
});

test("a failed discovery can recover, and other branch names have no agent branch", async () => {
  const error = unexpectedError();
  let failed = false;
  let branchReads = 0;
  const subject = follow({
    reads: {
      getAgentBranch: async () => {
        branchReads += 1;
        return agentBranch();
      },
      listAgentSessions: async () => {
        if (!failed) {
          failed = true;
          throw error;
        }
        return { items: [], nextCursor: null };
      },
      listAgentSessionEvents: async () => ({ items: [], nextCursor: null }),
    },
  });

  await subject.read();
  assert.deepEqual(subject.state().branch, { status: "error", error });
  await subject.read();
  assert.deepEqual(subject.state().branch, { status: "ready", value: null });
  assert.equal(branchReads, 0);
});

test("a start answer supplies the branch while a branch read is in flight", async () => {
  const answer = agentStart();
  const pending = Promise.withResolvers<AgentBranch>();
  const requested = Promise.withResolvers<void>();
  const subject = follow({
    reads: {
      getAgentBranch: () => {
        requested.resolve();
        return pending.promise;
      },
      listAgentSessions: async () => ({
        items: [answer.session],
        nextCursor: null,
      }),
      listAgentSessionEvents: async () => ({ items: [], nextCursor: null }),
    },
  });

  const reading = subject.read();
  await requested.promise;
  assert.equal(subject.apply({ kind: "start", answer }), true);
  assert.deepEqual(subject.state().sessions, {
    status: "ready",
    value: [answer.session],
  });
  pending.resolve({
    ...answer.branch,
    sandbox: { state: "lost", step: null, link: null },
  });
  await reading;
  assert.deepEqual(subject.state().branch, {
    status: "ready",
    value: answer.branch,
  });
});

test("older reads cannot replace session, tab and pull request write answers", async () => {
  const answer = agentStart();
  const { branch, session } = answer;
  const pendingBranch = Promise.withResolvers<AgentBranch>();
  const pendingSessions = Promise.withResolvers<AgentSessionPage>();
  const pendingEvents = Promise.withResolvers<AgentEventPage>();
  const subject = follow({
    initial: answer,
    tab: { kind: "open", sessionId: session.id },
    reads: {
      getAgentBranch: () => pendingBranch.promise,
      listAgentSessions: () => pendingSessions.promise,
      listAgentSessionEvents: () => pendingEvents.promise,
    },
  });
  const older = subject.read();
  const newer = agentSession({ id: "new-session" });
  const pull: AgentBranchPullRequest = {
    number: 4,
    state: "open",
    url: "https://github.com/jo/demo/pull/4",
  };
  const sent = agentMessage(3);

  subject.apply({ kind: "session", session: newer });
  subject.apply({ kind: "hidden", sessionId: session.id, hidden: true });
  subject.apply({
    kind: "pull-request",
    branchId: branch.id,
    pullRequest: pull,
  });
  subject.apply({ kind: "message", sessionId: session.id, event: sent });
  const expected = {
    branchId: branch.id,
    branch: { status: "ready", value: { ...branch, pullRequest: pull } },
    sessions: {
      status: "ready",
      value: [newer, { ...session, hidden: true, lastSequence: 3 }],
    },
    events: {
      sessionId: session.id,
      state: { status: "ready", value: [sent] },
    },
  };
  assert.deepEqual(subject.state(), expected);
  pendingBranch.resolve(branch);
  pendingSessions.resolve({ items: [session], nextCursor: null });
  pendingEvents.resolve({ items: [agentMessage(1)], nextCursor: null });
  await older;
  assert.deepEqual(subject.state(), expected);

  subject.apply({ kind: "hidden", sessionId: session.id, hidden: false });
  assert.deepEqual(subject.state().sessions, {
    status: "ready",
    value: [newer, { ...session, lastSequence: 3 }],
  });
});

test("switching the selected session discards its pending log and keeps branch facts through a failed poll", async () => {
  const answer = agentStart();
  const { branch, session } = answer;
  const second = agentSession({ id: "newer" });
  const older = Promise.withResolvers<AgentEventPage>();
  const started = Promise.withResolvers<void>();
  let unavailable = false;
  const subject = follow({
    initial: answer,
    tab: { kind: "open", sessionId: session.id },
    reads: {
      getAgentBranch: async () => {
        if (unavailable) throw unexpectedError();
        return branch;
      },
      listAgentSessions: async () => {
        if (unavailable) throw unexpectedError();
        return { items: [second, session], nextCursor: null };
      },
      listAgentSessionEvents: async (_projectId, id) => {
        if (id === second.id)
          return { items: [agentMessage(2)], nextCursor: null };
        started.resolve();
        return older.promise;
      },
    },
  });

  const waiting = subject.read();
  await started.promise;
  subject.select({ kind: "open", sessionId: second.id });
  await subject.read();
  const held = subject.state();
  older.resolve({ items: [agentMessage(1)], nextCursor: null });
  await waiting;
  assert.deepEqual(subject.state().events, {
    sessionId: second.id,
    state: { status: "ready", value: [agentMessage(2)] },
  });

  unavailable = true;
  await subject.read();
  assert.deepEqual(subject.state(), held);
});

test("the settled log is the session and the events of one read that got both, and an opening starts without one", async () => {
  const { session } = agentStart();
  const failing = { sessions: false, events: false };
  const subject = follow({
    initial: agentStart(),
    tab: { kind: "open", sessionId: session.id },
    reads: {
      getAgentBranch: async () => agentBranch(),
      listAgentSessions: async () => {
        if (failing.sessions) throw unexpectedError();
        return { items: [session], nextCursor: null };
      },
      listAgentSessionEvents: async (_projectId, _id, query) => {
        if (failing.events) throw unexpectedError();
        const items = query?.after === 0 ? [agentMessage(1)] : [];
        return { items, nextCursor: null };
      },
    },
  });
  const settled = { session, events: [agentMessage(1)] };
  assert.equal(subject.state().settled, undefined);
  await subject.read();
  assert.deepEqual(subject.state().settled, settled);

  const held = subject.state().settled;
  const event = agentMessage(2);
  subject.apply({ kind: "message", sessionId: session.id, event });
  assert.equal(subject.state().settled, held, "a write's answer");

  subject.select({ kind: "closed" });
  subject.select({ kind: "open", sessionId: session.id });
  assert.equal(subject.state().settled, undefined, "an opening");
  for (const read of ["sessions", "events"] as const) {
    failing[read] = true;
    await subject.read();
    assert.equal(subject.state().settled, undefined, `failed ${read}`);
    failing[read] = false;
  }
  await subject.read();
  assert.deepEqual(subject.state().settled, {
    session,
    events: [agentMessage(1), agentMessage(2)],
  });
});
