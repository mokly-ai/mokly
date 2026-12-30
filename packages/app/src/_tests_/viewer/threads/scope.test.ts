import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement } from "react";
import type { ReactNode } from "react";

import type { ThreadsParts } from "../../../viewer/threads/scope";
import {
  ProjectThreadsScope,
  useProjectThreads,
} from "../../../viewer/threads/scope";
import { agentSchedule } from "../../data/agent-fixtures";
import { thread } from "../../data/thread-fixtures";

/** The scope of the project pages, over a list of one thread per project. */
function scope() {
  const left: string[] = [];
  const parts: ThreadsParts = {
    reads: {
      everyThread: async (projectId) => ({
        items: [thread({ id: "thread-" + projectId })],
        truncated: false,
      }),
      updateThread: async () => thread(),
    },
    schedule: agentSchedule().schedule,
    live: {
      send: () => false,
      subscribe: (projectId) => () => left.push(projectId),
    },
  };
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(ProjectThreadsScope, { reader: "reader", parts, children });
  const hook = renderHook(
    ({ project }: { project: string | undefined }) =>
      useProjectThreads(project),
    { wrapper, initialProps: { project: "one" as string | undefined } },
  );
  const ids = () => {
    const { state } = hook.result.current;
    return state.status === "ready"
      ? state.value.map(({ id }) => id)
      : state.status;
  };
  return { ...hook, left, ids };
}

test("a write that answers after a move to another project adds no thread there", async () => {
  const { result, rerender, ids, unmount } = scope();
  await waitFor(() => assert.deepEqual(ids(), ["thread-one"]));
  const { put } = result.current;
  rerender({ project: "two" });
  await waitFor(() => assert.deepEqual(ids(), ["thread-two"]));
  act(() => put(thread({ id: "late", branch: "late" })));
  assert.deepEqual(ids(), ["thread-two"]);
  unmount();
});

test("a project with no threads ends the watch of the project before it", async () => {
  const { rerender, left, ids, unmount } = scope();
  await waitFor(() => assert.deepEqual(ids(), ["thread-one"]));
  rerender({ project: undefined });
  await waitFor(() => assert.deepEqual(left, ["one"]));
  assert.equal(ids(), "loading");
  unmount();
});
