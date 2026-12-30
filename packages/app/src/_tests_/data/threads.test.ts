import assert from "node:assert/strict";
import { test } from "node:test";

import {
  createThread,
  everyThread,
  getThread,
  openThread,
  updateThread,
} from "../../data/threads";

import { agentRequests } from "./agent-fixtures";
import { thread } from "./thread-fixtures";

const base = "/v1/projects/project/threads";

test("the list is read to its last page, in the state that the caller names", async (t) => {
  const first = thread();
  const second = thread({ id: "thread-2" });
  const requests = agentRequests(
    t,
    Response.json({ items: [first], nextCursor: "next" }),
    Response.json({ items: [second], nextCursor: null }),
  );
  const read = await everyThread("project", "archived");
  assert.deepEqual(read, { items: [first, second], truncated: false });
  assert.deepEqual(
    requests.map((request) => {
      const { pathname, searchParams } = new URL(request.url);
      return [pathname, searchParams.get("state"), searchParams.get("cursor")];
    }),
    [
      [base, "archived", null],
      [base, "archived", "next"],
    ],
  );
});

test("each write sends its body to its own route with the CSRF header", async (t) => {
  const made = { thread: thread(), branch: null, session: null };
  const requests = agentRequests(
    t,
    Response.json(made, { status: 201 }),
    Response.json(thread()),
    Response.json(thread()),
    Response.json(thread()),
  );
  assert.deepEqual(await createThread("project", { title: "Cards" }), made);
  await openThread("project", { pullRequest: 8 });
  await updateThread("project", "thread-1", { archived: true });
  await getThread("project", "k3v9x2ab");
  const sent = await Promise.all(
    requests.map(async (request) => [
      request.method,
      new URL(request.url).pathname,
      request.headers.get("X-CSRF-Token"),
      request.method === "GET" ? null : ((await request.json()) as unknown),
    ]),
  );
  assert.deepEqual(sent, [
    ["POST", base, "test-token", { title: "Cards" }],
    ["POST", base + "/open", "test-token", { pullRequest: 8 }],
    ["PATCH", base + "/thread-1", "test-token", { archived: true }],
    ["GET", base + "/k3v9x2ab", null, null],
  ]);
});
