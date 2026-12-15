import assert from "node:assert/strict";
import { test } from "node:test";

import { followAgentEvents } from "../../data/agent-events";
import { listAgentSessionEvents } from "../../data/agent-sessions";

import { agentMessage, agentRequests, agentSession } from "./agent-fixtures";

test("the log reads past a partial failure and fills the gap before a write answer", async (t) => {
  const { projectId, id, createdAt } = agentSession();
  const future = { kind: "turn-finished", sequence: 2, createdAt, duration: 1 };
  const first = agentMessage(1);
  const third = agentMessage(3);
  const fourth = agentMessage(4);
  const requests = agentRequests(
    t,
    Response.json({ items: [first], nextCursor: null }),
    Response.json({ items: [future], nextCursor: "2" }),
    Response.json({}, { status: 503 }),
    Response.json({ items: [third, fourth], nextCursor: null }),
  );
  const log = followAgentEvents(
    (after) => listAgentSessionEvents(projectId, id, { after }),
    () => {},
  );
  const current = () => true;

  await log.read(current);
  log.apply(fourth);
  assert.deepEqual(log.state(), { status: "ready", value: [first, fourth] });

  await log.read(current);
  assert.deepEqual(log.state(), {
    status: "ready",
    value: [first, future, fourth],
  });

  await log.read(current);
  assert.deepEqual(log.state(), {
    status: "ready",
    value: [first, future, third, fourth],
  });
  assert.deepEqual(
    requests.map((request) => new URL(request.url).searchParams.get("after")),
    ["0", "1", "2", "2"],
  );
});
