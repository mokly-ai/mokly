import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { ApiError } from "../../api/errors";
import type { ApiReason } from "../../api/reasons";
import { watchCommentThreads } from "../../data/comment-thread-watch";
import type { CommentThread } from "../../data/comments";
import type { LiveSubscription } from "../../data/live-client";
import type { Resource } from "../../data/use-resource";

import { agentSchedule } from "./agent-fixtures";
import { comment, thread, threadScope } from "./comment-fixtures";

const refused = (reason: ApiReason) =>
  new ApiError({
    code: "not-found",
    reason,
    message: "Refused",
    requestId: "request",
    status: 404,
  });

/** A watch whose list and thread reads answer from `stored`. */
function watcher(t: TestContext, refusal?: ApiReason) {
  const listed = [thread()];
  const clock = agentSchedule();
  let subscription: LiveSubscription = {};
  let shown: Resource<readonly CommentThread[]> = { status: "loading" };
  const stored = {
    listed,
    threads: new Map(listed.map((item) => [item.id, item])),
    refusal,
    hold: undefined as Promise<void> | undefined,
    broken: false,
  };
  const calls = { list: 0, threads: [] as string[], left: false };
  const watch = watchCommentThreads({
    ...threadScope,
    schedule: clock.schedule,
    live: {
      send: () => false,
      subscribe: (_projectId, sub) => {
        subscription = sub;
        return () => {
          calls.left = true;
        };
      },
    },
    reads: {
      listScreenCommentThreads: async () => {
        calls.list += 1;
        const { refusal } = stored;
        const answer = [...stored.listed];
        await stored.hold;
        if (refusal) throw refused(refusal);
        return answer;
      },
      getCommentThread: async (id) => {
        calls.threads.push(id);
        if (stored.broken) throw refused("unavailable");
        const found = stored.threads.get(id);
        if (!found) throw refused("not-found");
        return found;
      },
    },
    show: (next) => {
      shown = next;
    },
  });
  t.after(watch.stop);
  return {
    clock,
    stored,
    calls,
    watch,
    shown: () => shown,
    ids: () =>
      shown.status === "ready" ? shown.value.map(({ id }) => id) : shown.status,
    async notice(id: string) {
      subscription.onNotice?.({
        type: "notice",
        kind: "comment-thread",
        id,
        sequence: 2,
      });
      await setImmediate();
    },
    async resync() {
      subscription.onResync?.();
      await setImmediate();
    },
    socket: (state: "up" | "down") => subscription.onState?.(state),
  };
}

test("a notice of a shown thread replaces that thread alone", async (t) => {
  const page = watcher(t);
  await setImmediate();
  page.stored.threads.set(
    "thread-1",
    thread({ version: 2, state: "resolved" }),
  );
  await page.notice("thread-1");
  const shown = page.shown();
  assert.equal(shown.status === "ready" && shown.value[0].state, "resolved");
  assert.equal(page.calls.list, 1);
});

test("a notice of a deleted thread removes it", async (t) => {
  const page = watcher(t);
  await setImmediate();
  page.stored.threads.delete("thread-1");
  await page.notice("thread-1");
  assert.deepEqual(page.ids(), []);
});

test("a new thread of the screen shows after one list read, and a thread outside the scope is read once", async (t) => {
  const page = watcher(t);
  await setImmediate();
  const added = thread({ id: "thread-2" });
  page.stored.listed = [added, thread()];
  page.stored.threads.set("thread-2", added);
  page.stored.threads.set("other-screen", thread({ id: "other-screen" }));
  page.stored.threads.set(
    "other-branch",
    thread({ id: "other-branch", branch: "main" }),
  );
  page.stored.threads.set(
    "other-pull",
    thread({ id: "other-pull", pullRequest: 7 }),
  );
  await page.notice("thread-2");
  assert.deepEqual(page.ids(), ["thread-2", "thread-1"]);

  await page.notice("other-screen");
  await page.notice("other-screen");
  await page.notice("other-branch");
  await page.notice("other-branch");
  await page.notice("other-pull");
  await page.notice("other-pull");
  assert.deepEqual(page.calls.threads, [
    "thread-2",
    "other-screen",
    "other-branch",
    "other-pull",
  ]);
  assert.equal(page.calls.list, 3);
  assert.deepEqual(page.ids(), ["thread-2", "thread-1"]);
});

test("each resync reads the list, and those during a read share one later read", async (t) => {
  const page = watcher(t);
  const first = Promise.withResolvers<void>();
  await setImmediate();
  page.stored.hold = first.promise;
  await page.resync();
  await page.resync();
  await page.resync();
  assert.equal(page.calls.list, 2);
  first.resolve();
  await setImmediate();
  assert.equal(page.calls.list, 3);
});

test("a visible tab reads the list every 15 seconds only while no socket is open", async (t) => {
  const page = watcher(t);
  await setImmediate();
  page.clock.tick(15_000);
  await setImmediate();
  assert.equal(page.calls.list, 2);
  page.clock.show(false);
  page.clock.tick(15_000);
  await setImmediate();
  assert.equal(page.calls.list, 2);
  page.clock.show(true);
  await setImmediate();
  assert.equal(page.calls.list, 3);
  page.socket("up");
  page.clock.tick(15_000);
  await setImmediate();
  assert.equal(page.calls.list, 3);
});

test("a notice whose read fails for a while is caught up by the poll, also with an open socket", async (t) => {
  const page = watcher(t);
  await setImmediate();
  page.socket("up");
  page.stored.listed = [thread({ version: 2, state: "resolved" })];
  page.stored.broken = true;
  await page.notice("thread-1");
  page.stored.refusal = "unavailable";
  page.clock.tick(15_000);
  await setImmediate();
  assert.equal(page.calls.list, 2);
  page.stored.refusal = undefined;
  page.clock.tick(15_000);
  await setImmediate();
  const shown = page.shown();
  assert.equal(shown.status === "ready" && shown.value[0].state, "resolved");
  page.clock.tick(15_000);
  await setImmediate();
  assert.equal(page.calls.list, 3);
});

test("a failed list keeps the threads that asked for it", async (t) => {
  const page = watcher(t);
  await setImmediate();
  page.socket("up");
  page.stored.threads.set("elsewhere", thread({ id: "elsewhere" }));
  page.stored.refusal = "unavailable";
  await page.notice("elsewhere");
  page.stored.refusal = undefined;
  page.clock.tick(15_000);
  await setImmediate();
  await page.notice("elsewhere");
  assert.deepEqual(page.calls.threads, ["elsewhere"]);
});

test("a failed first read shows its error, and a failed later read keeps the threads", async (t) => {
  const page = watcher(t, "unavailable");
  await setImmediate();
  const failed = page.shown();
  assert.equal(failed.status === "error" && failed.error.reason, "unavailable");

  page.stored.refusal = undefined;
  page.watch.refresh();
  await setImmediate();
  assert.deepEqual(page.ids(), ["thread-1"]);
  page.stored.refusal = "unavailable";
  await page.resync();
  assert.deepEqual(page.ids(), ["thread-1"]);
});

test("a list read that refuses the reader takes the threads away", async (t) => {
  const page = watcher(t);
  await setImmediate();
  page.stored.refusal = "not-found";
  await page.resync();
  const shown = page.shown();
  assert.equal(shown.status === "error" && shown.error.reason, "not-found");
});

test("a new comment shows before the read of its thread answers", async (t) => {
  const page = watcher(t);
  await setImmediate();
  const reply = comment({ id: "comment-2", body: "Yes" });
  page.stored.threads.set(
    "thread-1",
    thread({ version: 2, comments: [comment(), reply] }),
  );
  const read = page.watch.startComment("thread-1")(reply);
  const before = page.shown();
  assert.equal(before.status === "ready" && before.value[0].comments.length, 2);
  await read;
  const after = page.shown();
  assert.equal(after.status === "ready" && after.value[0].version, 2);
});

test("a stopped watch leaves the project and shows nothing more", async (t) => {
  const page = watcher(t);
  page.watch.stop();
  await setImmediate();
  assert.equal(page.calls.left, true);
  assert.deepEqual(page.clock.intervals(), []);
  assert.equal(page.ids(), "loading");
});
