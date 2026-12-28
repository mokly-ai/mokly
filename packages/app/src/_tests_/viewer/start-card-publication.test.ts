import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act, renderHook } from "@testing-library/react";

import type { ViewSandbox } from "../../data/view-sandboxes";
import {
  startCardPublicationMs,
  usePublishedWhileStarting,
} from "../../viewer/start-card-publication";
import type { StartCardReads } from "../../viewer/start-card-publication";
import type { ViewSandboxStage } from "../../viewer/view-sandbox";

import { publication } from "./fixtures";

/*
 * The start card of a view sandbox, as `viewer-chrome-live-stage.md` gives
 * it: a publication of its commit that becomes ready replaces the card, and a
 * build that publishes leaves live screens on the stage.
 */

const pinned = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";
const head = "b2c3d4e5f60718293a4b5c6d7e8f9012345678a1";

function sandbox(state: "starting" | "running"): ViewSandbox {
  return {
    id: "view",
    projectId: "proj",
    reference: { kind: "branch", name: "topic" },
    commit: null,
    headSha: head,
    sandbox: { state, step: null, link: null },
  };
}

function card(t: TestContext, ready: Set<string>) {
  const asked: string[] = [];
  const timers: (() => void)[] = [];
  let reloads = 0;
  let visibility: DocumentVisibilityState = "visible";
  t.mock.getter(document, "visibilityState", () => visibility);
  const reads: StartCardReads = {
    readyPublicationAt: async (_project, commit) => {
      asked.push(commit);
      return ready.has(commit) ? publication({ headSha: commit }) : undefined;
    },
    every(ask, intervalMs) {
      assert.equal(intervalMs, startCardPublicationMs);
      timers.push(ask);
      return () => timers.splice(timers.indexOf(ask), 1);
    },
  };
  const reload = () => void (reloads += 1);
  const hook = renderHook(
    ({ stage, commit }: { stage: ViewSandboxStage; commit: string | null }) =>
      usePublishedWhileStarting(
        "proj",
        stage,
        { pinned: commit },
        reload,
        reads,
      ),
    { initialProps: { stage: { kind: "starting" }, commit: pinned } },
  );
  t.after(hook.unmount);
  return {
    hook,
    asked,
    reloads: () => reloads,
    hide: () => void (visibility = "hidden"),
    async show() {
      visibility = "visible";
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"));
        await new Promise((done) => setImmediate(done));
      });
    },
    async tick() {
      await act(async () => {
        for (const ask of [...timers]) ask();
        await new Promise((done) => setImmediate(done));
      });
    },
  };
}

test("the start card of a pinned commit reloads once a publication of the commit is ready", async (t) => {
  const ready = new Set<string>();
  const start = card(t, ready);
  await start.tick();
  assert.deepEqual(start.asked, [pinned]);
  assert.equal(start.reloads(), 0);
  ready.add(pinned);
  await start.tick();
  assert.equal(start.reloads(), 1);
});

test("the start card of the head asks for the commit that the sandbox checked out, and a hidden tab asks nothing", async (t) => {
  const start = card(t, new Set([head]));
  start.hook.rerender({ stage: { kind: "starting" }, commit: null });
  await start.tick();
  assert.deepEqual(start.asked, []);
  start.hook.rerender({
    stage: { kind: "starting", sandbox: sandbox("starting") },
    commit: null,
  });
  start.hide();
  await start.tick();
  assert.deepEqual(start.asked, []);
  await start.show();
  assert.deepEqual(start.asked, [head]);
  assert.equal(start.reloads(), 1);
});

test("live screens stay when a build publishes their commit", async (t) => {
  const start = card(t, new Set([pinned]));
  start.hook.rerender({
    stage: { kind: "live", sandbox: sandbox("running") },
    commit: pinned,
  });
  await start.tick();
  assert.deepEqual(start.asked, []);
  assert.equal(start.reloads(), 0);
});
