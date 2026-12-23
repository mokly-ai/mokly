import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { agentsOn } from "../data/agent-fixtures";

import { agentEntryFixture, stageOf } from "./agent-entry-fixture";

/*
 * A branch or project address while the page's configuration answer is pending,
 * as `viewer-address-state.md` gives it: the address waits, because an agent
 * branch shows its own stage where agents run, and an ordinary branch its
 * publication.
 */
for (const atProject of [false, true]) {
  const address = atProject ? "a project's address" : "a branch's address";

  test(`${address} waits for a pending configuration answer and keeps an agent branch's stage once agents run`, async (t) => {
    const app = agentEntryFixture(t, { atProject });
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

  test(`${address} resolves by the ordinary branch rules once the answer says agents are off`, async (t) => {
    const app = agentEntryFixture(t, { atProject });
    const ready = app.save("ready");
    const viewer = await app.mount({ kind: "pending" });
    await app.settle({ kind: "off" });
    assert.deepEqual(viewer.current.entry, {
      kind: "publication",
      publication: ready,
      ...(atProject
        ? { reference: { kind: "branch", name: app.state.branch.name } }
        : {}),
    });
    assert.equal(app.state.branchReads, 0);
  });
}
