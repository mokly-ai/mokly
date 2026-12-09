import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import type { AgentBranch } from "../../data/agent-branches";
import { watchAgentBranch } from "../../data/agent-watch";
import type { LiveSubscription } from "../../data/live-client";

import {
  agentBranch,
  agentSchedule,
  agentSession,
  agentStart,
} from "./agent-fixtures";

function watcher(t: TestContext, initialRead?: Promise<AgentBranch>) {
  const clock = agentSchedule();
  const starts = agentStart();
  const { branch, session } = starts;
  let branchAnswer = branch;
  let subscription: LiveSubscription = {};
  const lookup: string[] = [];
  const calls = { branch: 0, list: 0, events: 0, reports: 0, lookup };
  let left = false;
  const watch = watchAgentBranch({
    projectId: branch.projectId,
    branchName: branch.name,
    tab: { kind: "open", sessionId: session.id },
    initial: starts,
    schedule: clock.schedule,
    live: {
      subscribe: (_projectId, sub) => {
        subscription = sub;
        return () => {
          left = true;
        };
      },
    },
    reads: {
      getAgentBranch: async () => {
        calls.branch += 1;
        return calls.branch === 1 && initialRead ? initialRead : branchAnswer;
      },
      listAgentSessions: async () => {
        calls.list += 1;
        return { items: [session], nextCursor: null };
      },
      listAgentSessionEvents: async () => {
        calls.events += 1;
        return { items: [], nextCursor: null };
      },
      getAgentSession: async (_projectId, id) => {
        calls.lookup.push(id);
        return id === "new-session"
          ? agentSession({ id })
          : agentSession({
              id,
              agentBranchId: "elsewhere",
              branch: "elsewhere",
            });
      },
    },
    report: async () => {
      calls.reports += 1;
    },
    show: () => {},
  });
  t.after(watch.stop);
  return {
    watch,
    clock,
    subscription,
    calls,
    count: () => [calls.branch, calls.list, calls.events, calls.reports],
    left: () => left,
    nextBranch: (answer: AgentBranch) => {
      branchAnswer = answer;
    },
    notice: (kind: string, id: string) =>
      subscription.onNotice?.({ type: "notice", kind, id, sequence: 1 }),
  };
}

test("the branch watch follows socket cadence, pauses when hidden and refreshes on re-entry and resync", async (t) => {
  const subject = watcher(t);
  await setImmediate();
  assert.deepEqual(subject.subscription.kinds, [
    "agent-branch",
    "agent-session",
    "agent-event",
    "connect-link",
  ]);
  assert.deepEqual(subject.count(), [1, 1, 1, 1]);
  assert.deepEqual(subject.clock.intervals(), [3_000, 60_000]);

  subject.clock.tick(3_000);
  await setImmediate();
  assert.deepEqual(subject.count(), [2, 2, 2, 1]);
  subject.subscription.onState?.("up");
  assert.deepEqual(subject.clock.intervals(), [30_000, 60_000]);
  subject.clock.tick(30_000);
  await setImmediate();
  assert.deepEqual(subject.count(), [3, 3, 3, 1]);

  subject.clock.show(false);
  subject.notice("agent-event", "session-1");
  subject.subscription.onResync?.();
  subject.clock.tick(30_000);
  subject.clock.tick(60_000);
  await setImmediate();
  assert.deepEqual(subject.count(), [3, 3, 3, 1]);
  subject.clock.show(true);
  assert.deepEqual(subject.count(), [4, 4, 4, 2]);
  await setImmediate();

  subject.subscription.onResync?.();
  await setImmediate();
  assert.deepEqual(subject.count(), [5, 5, 5, 2]);
  subject.subscription.onState?.("down");
  assert.deepEqual(subject.clock.intervals(), [3_000, 60_000]);
  subject.watch.stop();
  assert.deepEqual(subject.clock.intervals(), []);
  assert.equal(subject.left(), true);
});

test("notices only refresh the affected branch, and a link notice reads its branch facts", async (t) => {
  const subject = watcher(t);
  const link = { id: "link", online: true };
  const linked = agentBranch({
    sandbox: { link, state: "running", step: null },
  });
  await setImmediate();
  subject.notice("agent-branch", "elsewhere");
  subject.notice("agent-event", "elsewhere-session");
  await setImmediate();
  assert.deepEqual(subject.count(), [1, 1, 1, 1]);
  assert.deepEqual(subject.calls.lookup, ["elsewhere-session"]);

  subject.notice("agent-branch", linked.id);
  await setImmediate();
  subject.notice("agent-session", "new-session");
  await setImmediate();
  subject.notice("agent-event", "new-session");
  await setImmediate();
  assert.deepEqual(subject.count(), [4, 4, 4, 1]);
  assert.deepEqual(subject.calls.lookup, ["elsewhere-session", "new-session"]);

  subject.nextBranch(linked);
  subject.notice("connect-link", "just-created");
  await setImmediate();
  assert.deepEqual(subject.count(), [5, 4, 4, 1]);
  subject.notice("connect-link", "other-link");
  assert.deepEqual(subject.count(), [5, 4, 4, 1]);
  subject.notice("connect-link", link.id);
  await setImmediate();
  assert.deepEqual(subject.count(), [6, 4, 4, 1]);
});

test("live wakes and a stop answer share one catch-up read after an in-flight read", async (t) => {
  const firstRead = Promise.withResolvers<AgentBranch>();
  const subject = watcher(t, firstRead.promise);
  subject.notice("agent-event", "session-1");
  subject.subscription.onResync?.();
  await setImmediate();
  assert.deepEqual(subject.count(), [1, 1, 1, 1]);
  firstRead.resolve(agentBranch());
  await setImmediate();
  assert.deepEqual(subject.count(), [2, 2, 2, 1]);
  subject.watch.apply({ kind: "stop", sessionId: "session-1" });
  await setImmediate();
  assert.deepEqual(subject.count(), [3, 3, 3, 1]);
});
