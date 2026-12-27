import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import {
  openViewSandbox,
  paused,
  record,
  running,
  starting,
} from "./view-sandbox-visit-fixture";
import type { Sandbox } from "./view-sandbox-visit-fixture";

/*
 * Live screens over stored screens that stop, as
 * `viewer-chrome-live-stage.md` gives them: Props offers Try again, and only
 * that press starts the sandbox again.
 */

const serveStopped: Sandbox = {
  state: "running",
  step: null,
  link: { id: "link", online: true, serve: "stopped" },
};

for (const [name, stopped] of [
  ["a paused sandbox", paused],
  ["a stopped serve", serveStopped],
] as const) {
  test(`live screens that ${name} ends stay failed over later reads until serve is ready`, async (t) => {
    const app = await openViewSandbox(t, running, true);
    await act(async () => app.viewer().liveStart?.start());
    await app.settle();
    await app.connect();
    assert.equal(app.stage().kind, "live");

    for (const next of [stopped, stopped, starting]) {
      app.state.sandbox = next;
      await app.linkNotice("link");
      assert.equal(app.viewer().entry.kind, "publication");
      assert.equal(app.viewer().liveStart?.state, "failed");
      assert.equal(app.viewer().behind, undefined);
    }
    assert.equal(app.state.starts, 1);
    assert.equal(app.state.reads, 3);

    app.state.sandbox = running;
    await app.linkNotice("link");
    assert.deepEqual(app.stage(), { kind: "live", sandbox: record(running) });
  });
}

test("an install that comes after the live screens stopped starts nothing", async (t) => {
  const app = await openViewSandbox(t, running, true);
  await act(async () => app.viewer().liveStart?.start());
  await app.settle();
  await app.read(serveStopped, 60_000);
  app.viewer().liveScreens.install("view:view");

  await app.read(serveStopped, 60_000);
  assert.equal(app.viewer().liveStart?.state, "failed");
  await app.read(paused, 60_000);
  assert.equal(app.state.starts, 1);
});

test("live screens that stay on the stage while their visit starts its reads again wait for Try again once they stop", async (t) => {
  const app = await openViewSandbox(t, running, true, () => undefined);
  await act(async () => app.viewer().liveStart?.start());
  await app.settle();
  app.viewer().liveScreens.install("view:view");
  await app.repository(false);
  await app.repository(true);
  assert.equal(app.stage().kind, "live");
  const { starts } = app.state;

  await app.read(paused, 60_000);
  assert.equal(app.viewer().liveStart?.state, "failed");
  assert.equal(app.state.starts, starts);
});

test("Try again after stopped live screens starts the sandbox and follows its start", async (t) => {
  const app = await openViewSandbox(t, running, true);
  await act(async () => app.viewer().liveStart?.start());
  await app.settle();
  await app.read(paused, 60_000);
  assert.equal(app.viewer().liveStart?.state, "failed");

  app.state.sandbox = starting;
  await act(async () => app.viewer().liveStart?.start());
  await app.settle();
  assert.equal(app.state.starts, 2);
  assert.equal(app.viewer().liveStart?.state, "starting");
  await app.read(running, 3_000);
  assert.equal(app.stage().kind, "live");
});

test("without a socket, stopped live screens show again once a read finds serve ready", async (t) => {
  const app = await openViewSandbox(t, running, true);
  await act(async () => app.viewer().liveStart?.start());
  await app.settle();
  await app.read(serveStopped, 60_000);
  assert.equal(app.viewer().liveStart?.state, "failed");
  await app.read(serveStopped, 60_000);
  assert.equal(app.viewer().liveStart?.state, "failed");

  await app.read(running, 60_000);
  assert.equal(app.stage().kind, "live");
  assert.equal(app.state.starts, 1);
});

test("live screens that a lost sandbox ends get no more timed reads, and Try again starts a new one", async (t) => {
  const app = await openViewSandbox(t, running, true);
  await act(async () => app.viewer().liveStart?.start());
  await app.settle();
  await app.read({ state: "lost", step: null, link: null }, 60_000);
  for (let minute = 0; minute < 3; minute += 1) {
    await act(async () => t.mock.timers.tick(60_000));
    await app.settle();
  }
  assert.equal(app.state.reads, 1);
  assert.equal(app.viewer().liveStart?.state, "failed");

  app.state.sandbox = starting;
  await act(async () => app.viewer().liveStart?.start());
  await app.settle();
  assert.equal(app.state.starts, 2);
  assert.equal(app.viewer().liveStart?.state, "starting");
});

test("a new visit after stopped live screens resumes the paused sandbox with its first prop edit", async (t) => {
  const app = await openViewSandbox(t, running, true);
  await act(async () => app.viewer().liveStart?.start());
  await app.settle();
  await app.read(paused, 60_000);
  assert.equal(app.viewer().liveStart?.state, "failed");

  await app.visitAgain();
  assert.equal(app.viewer().liveStart?.state, "idle");
  app.state.sandbox = starting;
  await act(async () => app.viewer().liveStart?.start());
  await app.settle();
  assert.equal(app.state.starts, 2);
  assert.equal(app.viewer().liveStart?.state, "starting");
});
