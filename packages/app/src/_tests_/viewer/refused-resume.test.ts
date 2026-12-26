import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import {
  minutes,
  offline,
  openViewSandbox,
  paused,
  record,
  running,
  starting,
} from "./view-sandbox-visit-fixture";

/*
 * A paused view sandbox whose resume the API refuses, as
 * `viewer-chrome-live-stage.md` gives it, where the stage shows only the
 * sandbox and where it shows the stored screens of the commit.
 */

test("a refused resume shows its card until a read finds the sandbox running, and starts nothing meanwhile", async (t) => {
  const app = await openViewSandbox(t, running);
  assert.equal(app.stage().kind, "live");
  assert.equal(app.state.starts, 1);

  app.state.refusal = "agent-minutes-spent";
  await app.read(paused, 60_000);
  assert.equal(app.state.starts, 2);
  assert.deepEqual(app.stage(), minutes);

  await app.read(paused, 60_000);
  assert.deepEqual(app.stage(), minutes);
  await app.read({ state: "lost", step: null, link: null }, 60_000);
  assert.deepEqual(app.stage(), minutes);
  assert.equal(app.state.starts, 2);

  await app.read(starting, 60_000);
  assert.deepEqual(app.stage(), {
    kind: "starting",
    sandbox: record(starting),
  });
  await app.read(running, 3_000);
  assert.equal(app.stage().kind, "live");

  // The next pause is a new one, so the app resumes the sandbox again.
  await app.read(paused, 60_000);
  assert.equal(app.state.starts, 3);
  assert.deepEqual(app.stage(), minutes);
});

test("Try again on the card of a refused resume calls the start route again", async (t) => {
  const app = await openViewSandbox(t, running);
  app.state.refusal = "unavailable";
  await app.read(paused, 60_000);
  assert.equal(app.stage().kind, "failed");
  await app.read(paused, 60_000);
  assert.equal(app.stage().kind, "failed");
  assert.equal(app.state.starts, 2);

  app.state.refusal = undefined;
  app.state.sandbox = starting;
  const { entry } = app.viewer();
  assert.equal(entry.kind, "view-sandbox");
  await act(async () => entry.onRetry?.());
  await app.settle();
  assert.equal(app.state.starts, 3);
  assert.equal(app.stage().kind, "starting");
});

test("over stored screens, a refused resume makes Props read-only until a read finds the sandbox running", async (t) => {
  const app = await openViewSandbox(t, starting, true);
  await act(async () => app.viewer().liveStart?.start());
  await app.settle();
  assert.equal(app.viewer().liveStart?.state, "starting");

  app.state.refusal = "agent-minutes-spent";
  await app.read(paused, 3_000);
  assert.equal(app.state.starts, 2);
  assert.equal(app.viewer().entry.kind, "publication");
  assert.equal(app.viewer().liveStart?.state, "unavailable");
  assert.equal(app.viewer().behind, undefined);

  await app.read(paused, 60_000);
  assert.equal(app.state.starts, 2);
  assert.equal(app.viewer().liveStart?.state, "unavailable");

  await app.read(running, 60_000);
  assert.equal(app.stage().kind, "live");
});

test("after a refused resume, only the sandbox's own link wakes a read", async (t) => {
  const app = await openViewSandbox(t, running);
  await app.connect();
  app.state.refusal = "agent-minutes-spent";
  app.state.sandbox = paused;
  await app.linkNotice("link");
  assert.deepEqual(app.stage(), minutes);
  assert.equal(app.state.reads, 1);

  await app.linkNotice("other-link");
  assert.equal(app.state.reads, 1);
  await app.linkNotice("link");
  assert.equal(app.state.reads, 2);
});

test("a link that returns while a read runs gets a read of its own", async (t) => {
  const app = await openViewSandbox(t, running);
  await app.connect();
  const held = Promise.withResolvers<void>();
  app.state.held = held.promise;
  app.state.sandbox = offline;
  await app.linkNotice("link");
  app.state.sandbox = running;
  await app.linkNotice("link");
  assert.equal(app.state.reads, 1);

  held.resolve();
  await app.settle();
  assert.equal(app.state.reads, 2);
  assert.deepEqual(app.stage(), { kind: "live", sandbox: record(running) });
});

test("a notice that comes before a refused resume gets a read after it", async (t) => {
  const app = await openViewSandbox(t, running);
  await app.connect();
  const held = Promise.withResolvers<void>();
  app.state.held = held.promise;
  app.state.refusal = "unavailable";
  app.state.sandbox = paused;
  await app.linkNotice("link");
  app.state.sandbox = running;
  await app.linkNotice("link");

  held.resolve();
  await app.settle();
  assert.equal(app.state.starts, 2);
  assert.equal(app.state.reads, 2);
  assert.equal(app.stage().kind, "live");
});
