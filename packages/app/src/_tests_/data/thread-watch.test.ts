import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { ApiError } from "../../api/errors";
import type { ApiReason } from "../../api/reasons";
import type { LiveSubscription } from "../../data/live-client";
import { watchThreads } from "../../data/thread-watch";
import type { ThreadsShown } from "../../data/thread-watch";
import type { Thread } from "../../data/threads";

import { agentSchedule } from "./agent-fixtures";
import { thread } from "./thread-fixtures";

const pollMs = 15_000;

const refused = (reason: ApiReason) =>
  new ApiError({
    code: "unavailable",
    reason,
    message: "Refused",
    requestId: "request",
    status: 503,
  });

const older = thread({ id: "older", activityAt: "2026-12-08T12:00:00Z" });
const newer = thread({ id: "newer", activityAt: "2026-12-09T12:00:00Z" });

/** A watch of the threads in `api.listed`, whose reads and writes a test holds. */
async function watcher(t: TestContext, refusal?: ApiReason) {
  const clock = agentSchedule();
  let subscription: LiveSubscription | undefined;
  let shown: ThreadsShown | undefined;
  const api = {
    listed: [older, newer],
    refusal,
    reads: 0,
    /** Holds the answer of a list read that has started. */
    hold: undefined as Promise<void> | undefined,
    write: async (): Promise<Thread> => older,
    /** Whether the answer of a write is the thread that the server has now. */
    keeps: true,
  };
  const watch = watchThreads({
    projectId: "project",
    schedule: clock.schedule,
    live: {
      send: () => false,
      subscribe: (_projectId, next) => {
        subscription = next;
        return () => {
          subscription = undefined;
        };
      },
    },
    reads: {
      everyThread: async () => {
        api.reads += 1;
        const { refusal } = api;
        const items = [...api.listed];
        await api.hold;
        if (refusal) throw refused(refusal);
        return { items, truncated: false };
      },
      updateThread: async () => {
        const answer = await api.write();
        if (!api.keeps) return answer;
        api.listed = api.listed.map((item) =>
          item.id === answer.id ? answer : item,
        );
        return answer;
      },
    },
    show: (next) => {
      shown = next;
    },
  });
  t.after(watch.stop);
  await setImmediate();
  return {
    api,
    clock,
    watch,
    subscription: () => subscription,
    ids: () => {
      const state = shown?.threads;
      return state?.status === "ready"
        ? state.value.map(({ id }) => id)
        : state?.status;
    },
    title: (id: string) => {
      const state = shown?.threads;
      return state?.status === "ready"
        ? state.value.find((item) => item.id === id)?.title
        : undefined;
    },
    failure: (id: string) => shown?.failures.get(id)?.reason,
  };
}

test("the newest activity comes first, also after a write moves a thread", async (t) => {
  const page = await watcher(t);
  assert.deepEqual(page.ids(), ["newer", "older"]);
  page.watch.put({ ...older, activityAt: "2026-12-10T12:00:00Z" });
  assert.deepEqual(page.ids(), ["older", "newer"]);
});

test("a change shows at once, and a refusal takes it back and stands until the next change", async (t) => {
  const page = await watcher(t);
  const answer = Promise.withResolvers<Thread>();
  page.api.write = () => answer.promise;
  const change = page.watch.change("older", { title: "Cards" });
  assert.equal(page.title("older"), "Cards");
  answer.reject(refused("unavailable"));
  await change;
  assert.equal(page.title("older"), older.title);
  assert.equal(page.failure("older"), "unavailable");

  page.api.write = async () => ({ ...older, title: "Cards" });
  const again = page.watch.change("older", { title: "Cards" });
  assert.equal(page.failure("older"), undefined);
  await again;
  assert.equal(page.title("older"), "Cards");
});

test("an archived thread leaves the list at once and comes back after a refusal", async (t) => {
  const page = await watcher(t);
  const answer = Promise.withResolvers<Thread>();
  page.api.write = () => answer.promise;
  const change = page.watch.change("newer", { archived: true });
  assert.deepEqual(page.ids(), ["older"]);
  answer.reject(refused("unavailable"));
  await change;
  assert.deepEqual(page.ids(), ["newer", "older"]);
});

test("the answer of a write wins over a list read that started before it", async (t) => {
  const page = await watcher(t);
  const hold = Promise.withResolvers<void>();
  page.api.hold = hold.promise;
  page.watch.refresh();
  const next = Promise.withResolvers<void>();
  page.api.hold = next.promise;
  page.watch.put({ ...older, title: "Cards" });
  hold.resolve();
  await setImmediate();
  assert.equal(page.title("older"), "Cards");
  // The read that the write starts is the newer answer.
  assert.equal(page.api.reads, 3);
  page.api.listed = [{ ...older, title: "Cards again" }];
  next.resolve();
  page.watch.refresh();
  await setImmediate();
  assert.equal(page.title("older"), "Cards again");
  assert.deepEqual(page.ids(), ["older"]);
});

test("a late answer of a change gives way to a newer change of another tab", async (t) => {
  const page = await watcher(t);
  const answer = Promise.withResolvers<Thread>();
  page.api.write = () => answer.promise;
  const change = page.watch.change("older", { title: "Cards" });
  const newest = { ...older, title: "Cards of another tab" };
  page.api.listed = [newest, newer];
  page.watch.refresh();
  await setImmediate();
  // The server stored this answer before the change of the other tab.
  page.api.keeps = false;
  answer.resolve({ ...older, title: "Cards" });
  await change;
  await setImmediate();
  assert.equal(page.title("older"), newest.title);
});

test("a notice reads the list again, and the poll reads only while no socket is open", async (t) => {
  const page = await watcher(t);
  assert.deepEqual(page.subscription()?.kinds, ["thread"]);
  page.api.listed = [newer];
  page.subscription()?.onNotice?.({
    type: "notice",
    kind: "thread",
    id: "older",
    sequence: 1,
  });
  await setImmediate();
  assert.deepEqual(page.ids(), ["newer"]);
  assert.equal(page.api.reads, 2);

  page.subscription()?.onState?.("up");
  page.clock.tick(pollMs);
  await setImmediate();
  assert.equal(page.api.reads, 2);
  page.subscription()?.onState?.("down");
  page.clock.tick(pollMs);
  await setImmediate();
  assert.equal(page.api.reads, 3);
});

test("a failed read keeps a good list, and the poll reads it again with the socket open", async (t) => {
  const page = await watcher(t);
  page.subscription()?.onState?.("up");
  page.api.refusal = "unavailable";
  page.watch.refresh();
  await setImmediate();
  assert.deepEqual(page.ids(), ["newer", "older"]);
  page.api.refusal = undefined;
  page.api.listed = [older];
  page.clock.tick(pollMs);
  await setImmediate();
  assert.deepEqual(page.ids(), ["older"]);
});

test("a reader without member access hears no notice and polls nothing", async (t) => {
  const page = await watcher(t, "permission-denied");
  assert.equal(page.ids(), "error");
  assert.equal(page.subscription(), undefined);
  page.clock.tick(pollMs);
  await setImmediate();
  assert.equal(page.api.reads, 1);
});
