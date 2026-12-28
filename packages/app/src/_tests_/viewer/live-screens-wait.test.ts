import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";

import { agentEntryFixture, liveSandbox, stageOf } from "./agent-entry-fixture";
import { sessionHost } from "./session-host-fixture";
import {
  openViewSandbox,
  paused,
  record,
  running,
  starting,
} from "./view-sandbox-visit-fixture";

/*
 * The time between the read that finds serve ready and the live screens on
 * the stage, as `viewer-chrome-live-stage.md` gives it: the access check runs,
 * and the reader sees no live screens yet.
 */

const none = () => undefined;

test("with an open socket, an agent stage whose access check failed reads each minute and finds the link's return", async (t) => {
  const host = sessionHost(t, [503, 503]);
  const app = agentEntryFixture(t, { useStage: host.useStage });
  app.state.branch = liveSandbox(app.state.branch);
  const viewer = await app.mount();
  await app.open();
  assert.deepEqual(stageOf(viewer.current.entry), { kind: "live" });

  // The read comes while the check runs, so it starts the second check, and
  // the link returns before that one ends: no notice comes after its 503.
  await app.notice("connect-link", "link");
  await act(async () => host.release());
  assert.equal(host.checks(), 2);
  const { branchReads } = app.state;

  await app.tick(60_000);
  assert.equal(app.state.branchReads, branchReads + 1);
  assert.equal(host.checks(), 3);
});

test("with an open socket, a view sandbox whose access check failed reads each minute until its live screens show", async (t) => {
  const host = sessionHost(t, [503, 503]);
  const app = await openViewSandbox(t, running, false, host.useStage);
  await app.connect();
  await app.linkNotice("link");
  await act(async () => host.release());
  assert.equal(host.checks(), 2);

  await app.read(running, 60_000);
  assert.equal(host.checks(), 3);

  await act(async () => app.viewer().liveScreens.install("view:view"));
  const { reads } = app.state;
  await act(async () => t.mock.timers.tick(600_000));
  await app.settle();
  assert.equal(app.state.reads, reads);
});

test("a read that finds the link offline counts, also when the publication's read after it fails", async (t) => {
  const host = sessionHost(t, [503, 503, 503]);
  let failing = false;
  const http: Middleware = {
    onRequest: ({ schemaPath }) =>
      failing && schemaPath.endsWith("/branches")
        ? Response.json({}, { status: 503 })
        : undefined,
  };
  api.use(http);
  t.after(() => api.eject(http));
  // The first middleware that answers wins, so the fixture's comes after.
  const app = agentEntryFixture(t, { useStage: host.useStage });
  const ready = liveSandbox(app.state.branch);
  app.state.branch = ready;
  await app.mount();
  await app.open();
  await act(async () => host.release());
  await app.notice("connect-link", "link");
  assert.equal(host.checks(), 3, "Both checks without a press are used up");

  failing = true;
  const link = { id: "link", online: false, serve: "starting" } as const;
  app.state.branch = {
    ...ready,
    sandbox: { state: "starting", step: "cloning", link },
  };
  await app.notice("connect-link", "link");
  failing = false;
  app.state.branch = ready;
  await app.tick(1_000);
  assert.equal(host.checks(), 4);
});

for (const [name, readFirst, checks] of [
  ["a read before the 503 keeps the check of the link's return", true, 3],
  ["a read after the 503 is the link's return", false, 2],
] as const) {
  test(`in one update, ${name}`, async (t) => {
    const host = sessionHost(t, [503, 503, 503]);
    const app = await openViewSandbox(t, running, false, host.useStage);
    await app.connect();
    assert.equal(host.checks(), 1);

    const settled = () => new Promise((done) => setImmediate(done));
    await act(async () => {
      if (readFirst) await app.linkNotice("link");
      host.release();
      await settled();
      if (!readFirst) await app.linkNotice("link");
    });
    assert.equal(host.checks(), 2);

    await app.linkNotice("link");
    assert.equal(host.checks(), checks);
    await app.linkNotice("link");
    assert.equal(host.checks(), checks, "The return started its one check");
  });
}

test("over stored screens, a sandbox that pauses before its live screens show resumes without a press", async (t) => {
  const app = await openViewSandbox(t, running, true, none);
  await act(async () => app.viewer().liveStart?.start());
  await app.settle();
  assert.deepEqual(app.stage(), { kind: "live", sandbox: record(running) });
  app.viewer().liveScreens.install("view:another");

  await app.read(paused, 60_000);
  assert.equal(app.state.starts, 2);
  assert.equal(app.viewer().liveStart?.state, "starting");

  await app.read(starting, 60_000);
  await app.read(running, 3_000);
  assert.equal(app.stage().kind, "live");
  assert.equal(app.state.starts, 2);
});

test("over stored screens, a serve that stops before its live screens show waits for Try again, also after a pause", async (t) => {
  const app = await openViewSandbox(t, running, true, none);
  await act(async () => app.viewer().liveStart?.start());
  await app.settle();

  const link = { id: "link", online: true, serve: "stopped" } as const;
  for (const next of [{ ...running, link }, paused]) {
    await app.read(next, 60_000);
    assert.equal(app.viewer().liveStart?.state, "failed");
  }
  assert.equal(app.state.starts, 1);
});
