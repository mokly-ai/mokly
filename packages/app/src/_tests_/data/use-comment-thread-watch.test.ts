import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, renderHook, waitFor } from "@testing-library/react";

import { pathEntry } from "../../data/comment-thread-entry";
import type { CommentThread } from "../../data/comments";
import { useCommentThreadWatch } from "../../data/use-comment-thread-watch";
import type {
  ThreadWatchParts,
  ThreadWatchScope,
} from "../../data/use-comment-thread-watch";

import { agentSchedule } from "./agent-fixtures";
import { comment, thread, threadScope } from "./comment-fixtures";

/** Watch parts whose list answers each screen with its own thread. */
function parts() {
  const calls = { lists: [] as string[], left: 0 };
  const read: ThreadWatchParts = {
    reads: {
      listScreenCommentThreads: async (_project, _publication, screenPath) => {
        const path = screenPath ?? "every";
        calls.lists.push(path);
        const { anchor } = thread();
        return [
          thread({
            id: "thread-" + path,
            anchor: { ...anchor, screenPath: path },
          }),
        ];
      },
      getCommentThread: async (id) => thread({ id }),
    },
    schedule: agentSchedule().schedule,
    live: {
      send: () => false,
      subscribe: () => () => {
        calls.left += 1;
      },
    },
  };
  return { read, calls };
}

const ids = (
  state: { status: string; value?: readonly CommentThread[] } | undefined,
) =>
  state?.status === "ready"
    ? state.value?.map((item) => item.id)
    : state?.status;

test("the watch reads the shown screen, and a new screen shows no list of the old one", async () => {
  const { read, calls } = parts();
  const { result, rerender, unmount } = renderHook(
    ({ scope }: { scope: ThreadWatchScope | undefined }) =>
      useCommentThreadWatch(scope, read),
    { initialProps: { scope: threadScope as ThreadWatchScope | undefined } },
  );
  await waitFor(() =>
    assert.deepEqual(ids(result.current.state), ["thread-app/home"]),
  );
  rerender({ scope: { ...threadScope, entry: pathEntry("app/settings") } });
  assert.equal(ids(result.current.state), "loading");
  await waitFor(() =>
    assert.deepEqual(ids(result.current.state), ["thread-app/settings"]),
  );
  assert.deepEqual(calls.lists, ["app/home", "app/settings"]);
  assert.equal(calls.left, 1);
  rerender({ scope: undefined });
  assert.equal(result.current.state, undefined);
  assert.equal(calls.left, 2);
  unmount();
});

test("a thread that a write answered shows in the list", async () => {
  const { read } = parts();
  const { result, unmount } = renderHook(() =>
    useCommentThreadWatch(threadScope, read),
  );
  await waitFor(() =>
    assert.deepEqual(ids(result.current.state), ["thread-app/home"]),
  );
  const made = thread({
    id: "made",
    comments: [comment({ createdAt: "2026-12-23T09:00:00Z" })],
  });
  act(() => result.current.put(made));
  assert.deepEqual(ids(result.current.state), ["made", "thread-app/home"]);
  unmount();
});
