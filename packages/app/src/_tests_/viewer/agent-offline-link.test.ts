import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  agentEntryFixture,
  liveSandbox,
  offlineLink,
  stageOf,
} from "./agent-entry-fixture";

/*
 * The stage of an agent branch while the link of its running sandbox is
 * offline: it keeps what it shows until the link is back or the sandbox is
 * lost, as `viewer-chrome-live-stage.md` says.
 */

test("while the link of a running sandbox is offline, the stage keeps the live screens until the link is back or the sandbox is lost", async (t) => {
  const app = agentEntryFixture(t);
  const ready = app.save("ready");
  const paused = app.state.branch;
  app.state.branch = liveSandbox(paused);
  const viewer = await app.mount();
  await app.open();
  assert.deepEqual(stageOf(viewer.current.entry), { kind: "live" });

  app.state.branch = offlineLink(app.state.branch);
  await app.notice("connect-link", "link");
  assert.deepEqual(stageOf(viewer.current.entry), { kind: "live" });
  assert.equal(viewer.current.onLatest, undefined);

  app.state.branch = liveSandbox(paused);
  await app.notice("connect-link", "link");
  assert.deepEqual(stageOf(viewer.current.entry), { kind: "live" });

  app.state.branch = offlineLink(app.state.branch);
  await app.notice("connect-link", "link");
  assert.deepEqual(stageOf(viewer.current.entry), { kind: "live" });

  app.state.branch = {
    ...paused,
    sandbox: { ...paused.sandbox, state: "lost" },
  };
  await app.notice("agent-branch", app.state.branch.id);
  assert.deepEqual(stageOf(viewer.current.entry), {
    kind: "publication",
    publication: ready,
  });
});

test("a branch that opens while the link of its running sandbox is offline shows its newest publication", async (t) => {
  const app = agentEntryFixture(t);
  const ready = app.save("ready");
  app.state.branch = offlineLink(app.state.branch);
  const viewer = await app.mount();
  assert.deepEqual(stageOf(viewer.current.entry), {
    kind: "publication",
    publication: ready,
  });

  // Nothing is shown to keep, so the link's return starts the live screens.
  app.state.branch = liveSandbox(app.state.branch);
  await app.open();
  await app.notice("connect-link", "link");
  assert.deepEqual(stageOf(viewer.current.entry), { kind: "live" });
});
