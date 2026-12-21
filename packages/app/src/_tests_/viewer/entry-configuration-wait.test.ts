import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { agentsOn } from "../data/agent-fixtures";

import { agentEntryFixture, stageOf } from "./agent-entry-fixture";

/*
 * A branch address while the page's configuration answer is pending, as
 * `viewer-address-state.md` gives it: the address waits, because an agent
 * branch keeps its address where agents run, and an ordinary branch leaves it
 * for its publication.
 */

test("an agent branch's address waits for a pending configuration answer and keeps its stage once agents run", async (t) => {
  const app = agentEntryFixture(t);
  const ready = app.save("ready");
  const viewer = await app.mount({ kind: "pending" });
  assert.deepEqual(viewer.current.entry, { kind: "loading" });
  assert.deepEqual(
    { branches: app.state.referenceReads, agent: app.state.branchReads },
    { branches: 0, agent: 0 },
  );

  await app.settle(agentsOn());
  assert.deepEqual(stageOf(viewer.current.entry), {
    kind: "publication",
    publication: ready,
  });
});

test("the same address resolves by the ordinary branch rules once the answer says agents are off", async (t) => {
  const app = agentEntryFixture(t);
  const ready = app.save("ready");
  const viewer = await app.mount({ kind: "pending" });
  await app.settle({ kind: "off" });
  assert.deepEqual(viewer.current.entry, {
    kind: "redirect",
    ref: { kind: "branch", name: ready.branch },
    commit: ready.headSha,
  });
  assert.equal(app.state.branchReads, 0);
});
