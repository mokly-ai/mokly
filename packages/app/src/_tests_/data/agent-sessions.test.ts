import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../../api/errors";
import {
  createAgentBranchSession,
  getAgentSession,
  getAgentTurnFileDiff,
  hideAgentSessionTab,
  listAgentSessionEvents,
  listAgentSessions,
  sendAgentSessionMessage,
  showAgentSessionTab,
  stopAgentSessionTurn,
} from "../../data/agent-sessions";

import { agentMessage, agentRequests, agentSession } from "./agent-fixtures";

test("a new session and a later message use the bodies of their two routes", async (t) => {
  const session = agentSession();
  const { projectId, agentBranchId, id } = session;
  const event = agentMessage(4);
  const requests = agentRequests(
    t,
    Response.json(session, { status: 201 }),
    Response.json(event, { status: 201 }),
  );

  assert.deepEqual(
    await createAgentBranchSession(projectId, agentBranchId, {
      message: "Begin",
    }),
    session,
  );
  assert.deepEqual(
    await sendAgentSessionMessage(projectId, id, { body: "Continue" }),
    event,
  );
  assert.deepEqual(
    requests.map((request) => [
      request.method,
      new URL(request.url).pathname,
      request.headers.get("X-CSRF-Token"),
    ]),
    [
      [
        "POST",
        `/v1/projects/${projectId}/agent-branches/${agentBranchId}/sessions`,
        "test-token",
      ],
      [
        "POST",
        `/v1/projects/${projectId}/agent-sessions/${id}/messages`,
        "test-token",
      ],
    ],
  );
  assert.deepEqual(await requests[0].json(), { message: "Begin" });
  assert.deepEqual(await requests[1].json(), { body: "Continue" });
});

test("the session and event reads keep paging and pass a new event kind through", async (t) => {
  const session = agentSession({ hidden: true });
  const { projectId, branch, id } = session;
  const page = { items: [session], nextCursor: "cursor/old" };
  const events = {
    items: [
      {
        kind: "turn-finished",
        sequence: 20,
        createdAt: session.createdAt,
        duration: 1,
      },
    ],
    nextCursor: "20",
  };
  const requests = agentRequests(
    t,
    Response.json(session),
    Response.json(page),
    Response.json(events),
  );

  assert.deepEqual(await getAgentSession(projectId, id), session);
  assert.deepEqual(
    await listAgentSessions(projectId, branch, {
      cursor: "cursor/new",
      limit: 2,
    }),
    page,
  );
  assert.deepEqual(
    await listAgentSessionEvents(projectId, id, { after: 19, limit: 1 }),
    events,
  );
  assert.deepEqual(
    requests.map((request) => [request.method, new URL(request.url).pathname]),
    [
      ["GET", `/v1/projects/${projectId}/agent-sessions/${id}`],
      ["GET", `/v1/projects/${projectId}/agent-sessions`],
      ["GET", `/v1/projects/${projectId}/agent-sessions/${id}/events`],
    ],
  );
  assert.deepEqual(Object.fromEntries(new URL(requests[1].url).searchParams), {
    branch,
    cursor: "cursor/new",
    limit: "2",
  });
  assert.deepEqual(Object.fromEntries(new URL(requests[2].url).searchParams), {
    after: "19",
    limit: "1",
  });
});

test("stop, hide and show send no body and accept 204", async (t) => {
  const { projectId, id } = agentSession();
  const empty = () => new Response(null, { status: 204 });
  const requests = agentRequests(t, empty(), empty(), empty());

  assert.equal(await stopAgentSessionTurn(projectId, id), undefined);
  assert.equal(await hideAgentSessionTab(projectId, id), undefined);
  assert.equal(await showAgentSessionTab(projectId, id), undefined);
  assert.deepEqual(
    requests.map((request) => [request.method, new URL(request.url).pathname]),
    [
      ["POST", `/v1/projects/${projectId}/agent-sessions/${id}/stop`],
      ["PUT", `/v1/projects/${projectId}/agent-sessions/${id}/hidden`],
      ["DELETE", `/v1/projects/${projectId}/agent-sessions/${id}/hidden`],
    ],
  );
  for (const request of requests) {
    assert.equal(request.headers.get("X-CSRF-Token"), "test-token");
    assert.equal(await request.text(), "");
  }
});

// Catches a read of the wrong file or turn, and a refusal that loses its
// reason or its reference on the way to the diff under the turn.
test("a file's diff is read by its turn and its place in the turn's files, with each of the runner's answers and each refusal typed", async (t) => {
  const { projectId, id } = agentSession();
  const turnId = "7b0f3c55-30a9-4b4c-9d0a-5d4f4f4f6c11";
  const answers = [
    {
      result: "diff",
      path: "src/home.tsx",
      baseBranch: "main",
      patch: "@@ -1 +1 @@\n-old\n+new\n",
      binary: false,
    },
    { result: "file-not-found" },
    { result: "file-unavailable" },
    { result: "file-too-large" },
  ] as const;
  const refusals = [
    ["failed-precondition", "agent-sandbox-paused", 400],
    ["failed-precondition", "agent-sandbox-lost", 400],
    ["unavailable", "agent-runner-unavailable", 503],
  ] as const;
  const requests = agentRequests(
    t,
    ...answers.map((answer) => Response.json(answer)),
    ...refusals.map(([code, reason, status]) =>
      Response.json(
        {
          error: { code, reason, message: reason, request_id: "ref-" + reason },
        },
        { status },
      ),
    ),
  );

  for (const [index, answer] of answers.entries())
    assert.deepEqual(
      await getAgentTurnFileDiff(projectId, id, turnId, index),
      answer,
    );
  for (const [, reason, status] of refusals)
    await assert.rejects(
      getAgentTurnFileDiff(projectId, id, turnId, 0),
      (caught: unknown) => {
        assert.ok(caught instanceof ApiError);
        assert.deepEqual(
          [caught.reason, caught.status, caught.requestId],
          [reason, status, "ref-" + reason],
        );
        return true;
      },
    );
  const turn = `/v1/projects/${projectId}/agent-sessions/${id}/turns/${turnId}`;
  assert.deepEqual(
    requests.map((request) => [request.method, new URL(request.url).pathname]),
    [0, 1, 2, 3, 0, 0, 0].map((index) => [
      "GET",
      `${turn}/files/${index}/diff`,
    ]),
  );
});
