import assert from "node:assert/strict";
import { test } from "node:test";

import {
  createCommentThread,
  deleteComment,
  editComment,
  getCommentThread,
  listScreenCommentThreads,
  replyToCommentThread,
  setCommentThreadState,
} from "../../data/comments";

import { agentRequests } from "./agent-fixtures";
import { comment, thread, threadScope } from "./comment-fixtures";

const sent = (request: Request) => [
  request.method,
  new URL(request.url).pathname,
  request.headers.get("X-CSRF-Token"),
  request.headers.get("Idempotency-Key"),
];

test("the threads of a screen are read in every state to the last page", async (t) => {
  const first = thread();
  const second = thread({ id: "thread-2", state: "resolved" });
  const requests = agentRequests(
    t,
    Response.json({ items: [first], nextCursor: "next/page" }),
    Response.json({ items: [second], nextCursor: null }),
  );

  assert.deepEqual(
    await listScreenCommentThreads(
      "project",
      { kind: "pull-request", number: 7 },
      "app/home",
    ),
    [first, second],
  );
  assert.deepEqual(
    requests.map(({ url }) => {
      const { pathname, searchParams } = new URL(url);
      return [pathname, Object.fromEntries(searchParams)];
    }),
    [{}, { cursor: "next/page" }].map((page) => [
      "/v1/projects/project/comment-threads",
      {
        pullRequest: "7",
        screenPath: "app/home",
        state: "all",
        limit: "100",
        ...page,
      },
    ]),
  );
});

test("a new thread and a reply carry the key of their command", async (t) => {
  const started = thread();
  const reply = comment({ id: "comment-2" });
  const requests = agentRequests(
    t,
    Response.json(started, { status: 201 }),
    Response.json(reply, { status: 201 }),
  );
  const body = {
    reference: threadScope.reference,
    anchor: started.anchor,
    body: "Could it fill the width?",
  };

  assert.deepEqual(
    await createCommentThread("project", body, "key-1"),
    started,
  );
  assert.deepEqual(
    await replyToCommentThread("thread-1", { body: "Yes" }, "key-2"),
    reply,
  );
  assert.deepEqual(requests.map(sent), [
    ["POST", "/v1/projects/project/comment-threads", "test-token", "key-1"],
    ["POST", "/v1/comment-threads/thread-1/comments", "test-token", "key-2"],
  ]);
  assert.deepEqual(await requests[0].json(), body);
  assert.deepEqual(await requests[1].json(), { body: "Yes" });
});

test("a change of a thread or a comment names the version that the reader sees", async (t) => {
  const resolved = thread({ state: "resolved", version: 4 });
  const edited = comment({ body: "Fill it", version: 3 });
  const requests = agentRequests(
    t,
    Response.json(resolved),
    Response.json(edited),
    new Response(null, { status: 204 }),
    Response.json(resolved),
  );

  assert.deepEqual(
    await setCommentThreadState("thread-1", { state: "resolved", version: 3 }),
    resolved,
  );
  assert.deepEqual(
    await editComment("comment-1", { body: "Fill it", version: 2 }),
    edited,
  );
  assert.equal(await deleteComment("comment-1", { version: 3 }), undefined);
  assert.deepEqual(await getCommentThread("thread-1"), resolved);
  assert.deepEqual(requests.map(sent), [
    ["PATCH", "/v1/comment-threads/thread-1", "test-token", null],
    ["PATCH", "/v1/comments/comment-1", "test-token", null],
    ["DELETE", "/v1/comments/comment-1", "test-token", null],
    ["GET", "/v1/comment-threads/thread-1", null, null],
  ]);
  assert.deepEqual(
    await Promise.all(requests.slice(0, 3).map((request) => request.json())),
    [
      { state: "resolved", version: 3 },
      { body: "Fill it", version: 2 },
      { version: 3 },
    ],
  );
});
