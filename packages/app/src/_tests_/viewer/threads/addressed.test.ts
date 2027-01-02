import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act, renderHook, waitFor } from "@testing-library/react";

import type { Thread } from "../../../data/threads";
import { useListedBranch } from "../../../viewer/agent/listed-branch";
import { useAddressedThread } from "../../../viewer/threads/addressed";
import type { ProjectThreads } from "../../../viewer/threads/scope";
import { apiFailure } from "../../api-responses";
import { agentRequests } from "../../data/agent-fixtures";
import { thread } from "../../data/thread-fixtures";

const cards = thread();

function listOf(state: ProjectThreads["state"]): ProjectThreads {
  const nothing = () => undefined;
  return {
    state,
    listReads: 1,
    failures: new Map(),
    refresh: nothing,
    put: nothing,
    change: nothing,
    control: undefined,
    setControl: nothing,
  };
}

/** The thread of an address, with the list and the API's answers of a case. */
function addressed(t: TestContext, listed: Thread[], ...answers: Response[]) {
  const requests = agentRequests(t, ...answers);
  return { ...opened(listed), requests };
}

/** The hook of one address, on the API's answers that the test already gave. */
function opened(listed: Thread[]) {
  return renderHook(
    ({ threads, shortId }: { threads: Thread[]; shortId?: string }) =>
      useAddressedThread(
        "project",
        shortId,
        listOf({ status: "ready", value: threads }),
      ),
    { initialProps: { threads: listed, shortId: cards.shortId } },
  );
}

test("a listed thread needs no read of its own, follows the list, and stays after it leaves the list", async (t) => {
  const page = addressed(t, [cards]);
  assert.deepEqual(page.result.current, { kind: "ready", thread: cards });
  const moved = { ...cards, branch: "jo/other" };
  page.rerender({ threads: [moved], shortId: cards.shortId });
  assert.deepEqual(page.result.current, { kind: "ready", thread: moved });
  page.rerender({ threads: [], shortId: cards.shortId });
  assert.deepEqual(page.result.current, { kind: "ready", thread: moved });
  assert.equal(page.requests.length, 0);
});

test("a thread that the list does not hold is read by its short ID", async (t) => {
  const archived = { ...cards, archivedAt: cards.createdAt };
  const page = addressed(t, [], Response.json(archived));
  assert.equal(page.result.current.kind, "reading");
  await waitFor(() =>
    assert.deepEqual(page.result.current, { kind: "ready", thread: archived }),
  );
  assert.ok(page.requests[0]?.url.endsWith("/threads/" + cards.shortId));
});

test("a short ID of no thread is missing, and a busy API is a failure with a retry", async (t) => {
  const answer = (reason: "not-found" | "unavailable") => {
    const { status, body } = apiFailure(reason);
    return new Response(body, {
      status,
      headers: { "content-type": "application/json" },
    });
  };
  const answers = [answer("not-found"), answer("unavailable")];
  const gone = addressed(t, [], ...answers, Response.json(cards));
  await waitFor(() => assert.equal(gone.result.current.kind, "missing"));
  gone.unmount();
  const busy = opened([]);
  await waitFor(() => assert.equal(busy.result.current.kind, "failed"));
  const failed = busy.result.current;
  act(() => {
    if (failed.kind === "failed") failed.retry();
  });
  await waitFor(() => assert.equal(busy.result.current.kind, "ready"));
});

test("an address of no thread reads nothing", (t) => {
  const requests = agentRequests(t);
  const { result } = renderHook(() =>
    useAddressedThread("project", undefined, listOf({ status: "loading" })),
  );
  assert.deepEqual(result.current, { kind: "none" });
  assert.equal(requests.length, 0);
});

test("a branch is listed only under its exact name, and nothing is read until it matters", async (t) => {
  const branch = (name: string) => ({
    name,
    default: false,
    committedAt: null,
    thread: null,
  });
  const requests = agentRequests(
    t,
    Response.json({ items: [branch("topic-2")], nextCursor: null }),
    Response.json({ items: [branch("topic"), branch("x")], nextCursor: null }),
  );
  const { result, rerender } = renderHook(
    (input: { name: string; enabled: boolean }) =>
      useListedBranch({ projectId: "project", ...input }).state,
    { initialProps: { name: "topi", enabled: false } },
  );
  assert.equal(result.current.status, "loading");
  assert.equal(requests.length, 0);
  rerender({ name: "topi", enabled: true });
  await waitFor(() =>
    assert.deepEqual(result.current, { status: "ready", value: false }),
  );
  rerender({ name: "topic", enabled: true });
  await waitFor(() =>
    assert.deepEqual(result.current, { status: "ready", value: true }),
  );
  assert.equal(new URL(requests[1]!.url).searchParams.get("search"), "topic");
});
