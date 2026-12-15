import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../../api/errors";
import {
  createAgentBranch,
  getAgentBranch,
  listStartBranches,
  openAgentBranchPullRequest,
  reportAgentBranchReader,
  suggestAgentBranchName,
} from "../../data/agent-branches";

import { agentRequests, agentStart } from "./agent-fixtures";

test("the branch start uses the proposed name and sends the CSRF and request headers", async (t) => {
  const answer = agentStart();
  const projectId = answer.branch.projectId;
  const body = {
    startBranch: "feature/start",
    message: "Edit the form",
    name: answer.branch.name,
  };
  const requests = agentRequests(t, Response.json(answer, { status: 201 }));

  assert.deepEqual(await createAgentBranch(projectId, body), answer);
  const [sent] = requests;
  assert.equal(
    new URL(sent.url).pathname,
    `/v1/projects/${projectId}/agent-branches`,
  );
  assert.equal(sent.method, "POST");
  assert.equal(sent.headers.get("X-CSRF-Token"), "test-token");
  assert.match(sent.headers.get("x-request-id") ?? "", /^[0-9a-f-]{36}$/);
  assert.deepEqual(await sent.json(), body);
});

test("the branch reads keep a name suggestion and the start branch page cursor", async (t) => {
  const { branch } = agentStart();
  const proposed = { name: branch.name };
  const page = {
    items: [{ name: "feature/a+b", default: false, committedAt: null }],
    nextCursor: "next-page",
  };
  const requests = agentRequests(
    t,
    Response.json(branch),
    Response.json(proposed),
    Response.json(page),
  );
  const projectId = branch.projectId;

  assert.deepEqual(await getAgentBranch(projectId, branch.id), branch);
  assert.deepEqual(await suggestAgentBranchName(projectId), proposed);
  assert.deepEqual(
    await listStartBranches(projectId, {
      search: "a+b/",
      cursor: "older",
      limit: 4,
    }),
    page,
  );
  assert.deepEqual(
    requests.map((request) => [request.method, new URL(request.url).pathname]),
    [
      ["GET", `/v1/projects/${projectId}/agent-branches/${branch.id}`],
      ["GET", `/v1/projects/${projectId}/agent-branches/name-suggestion`],
      ["GET", `/v1/projects/${projectId}/start-branches`],
    ],
  );
  assert.deepEqual(Object.fromEntries(new URL(requests[2].url).searchParams), {
    search: "a+b/",
    cursor: "older",
    limit: "4",
  });
});

test("both pull request answers have a body and the reader report accepts an empty answer", async (t) => {
  const { branch } = agentStart();
  const pull = {
    number: 9,
    state: "open",
    url: "https://github.com/jo/demo/pull/9",
  };
  const requests = agentRequests(
    t,
    Response.json(pull, { status: 201 }),
    Response.json(pull),
    new Response(null, { status: 204 }),
  );
  const { projectId, id } = branch;

  assert.deepEqual(await openAgentBranchPullRequest(projectId, id), pull);
  assert.deepEqual(await openAgentBranchPullRequest(projectId, id), pull);
  assert.equal(await reportAgentBranchReader(projectId, id), undefined);
  assert.deepEqual(
    requests.map((request) => new URL(request.url).pathname),
    [
      `/v1/projects/${projectId}/agent-branches/${id}/pull-request`,
      `/v1/projects/${projectId}/agent-branches/${id}/pull-request`,
      `/v1/projects/${projectId}/agent-branches/${id}/reader`,
    ],
  );
  for (const request of requests) {
    assert.equal(request.method, "POST");
    assert.equal(request.headers.get("X-CSRF-Token"), "test-token");
    assert.equal(await request.text(), "");
  }
});

test("the branch start keeps the typed sandbox-limit refusal and its request reference", async (t) => {
  const { branch, session } = agentStart();
  const data = { branches: [{ branch, session }] };
  agentRequests(
    t,
    Response.json(
      {
        error: {
          code: "resource-exhausted",
          reason: "agent-sandbox-limit",
          message: "Limit reached",
          request_id: "ref-3",
          data,
        },
      },
      { status: 429 },
    ),
  );

  await assert.rejects(
    createAgentBranch(branch.projectId, {
      startBranch: "main",
      message: "Start",
    }),
    (caught: unknown) => {
      assert.ok(caught instanceof ApiError);
      assert.equal(caught.reason, "agent-sandbox-limit");
      assert.equal(caught.requestId, "ref-3");
      assert.deepEqual(caught.dataFor("agent-sandbox-limit"), data);
      return true;
    },
  );
});
