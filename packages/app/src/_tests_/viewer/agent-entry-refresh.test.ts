import "../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { act } from "@testing-library/react";
import { isValidElement } from "react";

import { agentEntryFixture, liveSandbox, stageOf } from "./agent-entry-fixture";
import { build } from "./build-fixtures";
import { building, owner } from "./stage-view-fixtures";

test("the agent stage finds a ready publication past the branch and history page caps", async (t) => {
  const app = agentEntryFixture(t, { olderPages: 20 });
  const target = app.save("agent-ready");
  app.save("start-ready", app.state.branch.startBranch);
  const viewer = await app.mount();
  assert.deepEqual(stageOf(viewer.current.entry), {
    kind: "publication",
    publication: target,
  });
  assert.equal(app.state.referenceReads, 20);
  assert.equal(app.state.exactPublicationReads, 0);
  assert.deepEqual(
    app.state.publicationReads.filter(
      ([name]) => name === app.state.branch.name,
    ),
    Array.from({ length: 21 }, (_, i) => [app.state.branch.name, i * 50]),
  );
});

test("the visible poll offers the latest publication and pressing the offer resolves again", async (t) => {
  const app = agentEntryFixture(t);
  const shown = app.save("shown");
  const viewer = await app.mount();

  app.save("offered");
  await app.tick(60_000);
  assert.deepEqual(stageOf(viewer.current.entry), {
    kind: "publication",
    publication: shown,
  });
  const openLatest = viewer.current.onLatest;
  assert.equal(typeof openLatest, "function");

  const latest = app.save("arrived-after-offer");
  await act(async () => openLatest?.());
  assert.deepEqual(stageOf(viewer.current.entry), {
    kind: "publication",
    publication: latest,
  });
  assert.equal(viewer.current.onLatest, undefined);
});

test("the visible poll replaces an unpublished card when the start branch publishes", async (t) => {
  const app = agentEntryFixture(t);
  const viewer = await app.mount();
  assert.equal(stageOf(viewer.current.entry).kind, "unpublished");

  const ready = app.save("first", app.state.branch.startBranch);
  await app.tick(60_000);
  assert.deepEqual(stageOf(viewer.current.entry), {
    kind: "publication",
    publication: ready,
  });
  assert.equal(viewer.current.onLatest, undefined);
});

test("notices and resync offer newer publications and switch the stage when live screens start or stop", async (t) => {
  const app = agentEntryFixture(t);
  const first = app.save("first");
  const viewer = await app.mount();
  await app.open();

  app.save("second");
  await app.notice("agent-branch", app.state.branch.id);
  assert.deepEqual(stageOf(viewer.current.entry), {
    kind: "publication",
    publication: first,
  });
  assert.equal(typeof viewer.current.onLatest, "function");

  const third = app.save("third");
  await app.resync();
  assert.deepEqual(stageOf(viewer.current.entry), {
    kind: "publication",
    publication: first,
  });
  assert.equal(typeof viewer.current.onLatest, "function");

  const paused = app.state.branch;
  app.state.branch = liveSandbox(paused);
  await app.notice("connect-link", "link");
  assert.deepEqual(stageOf(viewer.current.entry), { kind: "live" });
  assert.equal(viewer.current.onLatest, undefined);
  const liveReads = app.state.publicationReads.length;
  const liveBranchReads = app.state.branchReads;
  await app.tick(60_000);
  assert.equal(app.state.branchReads, liveBranchReads);
  assert.equal(app.state.publicationReads.length, liveReads);

  app.state.branch = paused;
  await app.resync();
  assert.deepEqual(stageOf(viewer.current.entry), {
    kind: "publication",
    publication: third,
  });
  assert.equal(viewer.current.onLatest, undefined);
});

test("a live stage polls after five failed socket opens and resumes notices after a read", async (t) => {
  const app = agentEntryFixture(t);
  const paused = app.state.branch;
  app.state.branch = liveSandbox(paused);
  const viewer = await app.mount();
  assert.deepEqual(stageOf(viewer.current.entry), { kind: "live" });

  for (const delay of [500, 1_000, 2_000, 4_000, 8_000]) {
    await app.failOpen();
    await app.tick(delay);
  }
  assert.equal(app.sockets.length, 5);
  const ready = app.save("after-pause");
  app.state.branch = paused;
  await app.tick(44_499);
  assert.equal(app.state.branchReads, 1);
  await app.tick(1);
  assert.deepEqual(stageOf(viewer.current.entry), {
    kind: "publication",
    publication: ready,
  });
  assert.equal(app.state.branchReads, 2);
  assert.equal(app.sockets.length, 6);
});

test("a failed background read keeps the stage and watch until a visible retry recovers", async (t) => {
  const app = agentEntryFixture(t);
  const first = app.save("first");
  const viewer = await app.mount();
  await app.open();

  app.state.readFails = true;
  await app.notice("agent-branch", app.state.branch.id);
  assert.deepEqual(stageOf(viewer.current.entry), {
    kind: "publication",
    publication: first,
  });
  assert.equal(app.state.closed, 0);
  let reads = app.state.branchReads;
  for (const delay of [1_000, 2_000, 4_000, 8_000, 16_000, 32_000, 60_000]) {
    await app.tick(delay);
    reads += 1;
    assert.equal(app.state.branchReads, reads);
  }

  app.state.readFails = false;
  app.state.branch = liveSandbox(app.state.branch);
  await app.tick(60_000);
  assert.deepEqual(stageOf(viewer.current.entry), { kind: "live" });
  assert.equal(app.sockets.length, 1);
  assert.equal(app.state.closed, 0);
});

test("the hidden tab pauses reads and refreshes when it becomes visible", async (t) => {
  const app = agentEntryFixture(t);
  const viewer = await app.mount();
  const reads = app.state.branchReads;
  app.save("ready-while-hidden");
  await app.showTab(false);
  await app.tick(60_000);
  assert.equal(app.state.branchReads, reads);
  assert.equal(stageOf(viewer.current.entry).kind, "unpublished");
  await app.showTab(true);
  assert.equal(stageOf(viewer.current.entry).kind, "publication");
});

test("a failed first agent branch read shows the error card until Try again", async (t) => {
  const routerDouble = new URL("../press-doubles.ts", import.meta.url).href;
  // `@mokly/ui`, which the view sandbox's starting card draws from, exports
  // only its ES modules.
  const modules = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "expo-router")
        return { url: routerDouble, shortCircuit: true };
      if (specifier.startsWith("@mokly/ui/"))
        return next(specifier, {
          ...context,
          conditions: [...context.conditions, "import"],
        });
      return next(specifier, context);
    },
  });
  t.after(() => modules.deregister());
  const { StageError } = await import("../../viewer/stage");
  const { stageView } = await import("../../viewer/stage-view");
  const app = agentEntryFixture(t, { firstReadFails: true });
  const viewer = await app.mount();
  const { entry, build, reload } = viewer.current;
  const nothing = () => undefined;
  const card = stageView({
    entry,
    project: building,
    workspace: owner,
    access: { status: "open" },
    catalogue: { read: { status: "idle" } },
    isPullRequest: false,
    named: false,
    member: true,
    build: build.watch,
    actions: {
      onChoose: nothing,
      onRetryEntry: reload,
      onRetryWorkspace: nothing,
      onRetryAccess: nothing,
      onRetryBuild: nothing,
      onCancelled: nothing,
      onReload: nothing,
      onOpenBilling: nothing,
    },
  });
  assert.equal(card.status, "unavailable");
  assert.ok(isValidElement(card.message));
  assert.equal(card.message.type, StageError);
  assert.equal(app.sockets.length, 0);
  await app.tick(60_000);
  assert.equal(app.state.branchReads, 1);

  app.state.readFails = false;
  await act(async () => reload());
  assert.equal(stageOf(viewer.current.entry).kind, "unpublished");
});

test("the agent stage follows a running build until its publication is ready", async (t) => {
  const app = agentEntryFixture(t);
  const running = build({
    projectId: app.state.branch.projectId,
    branch: app.state.branch.name,
  });
  app.state.build = running;
  const viewer = await app.mount();
  assert.deepEqual(stageOf(viewer.current.entry), {
    kind: "build",
    buildId: running.id,
    route: false,
  });
  assert.equal(viewer.current.build.watch.status, "ready");
  await app.open();

  const ready = app.save("built");
  app.state.build = { ...running, state: "published", publicationId: ready.id };
  await app.notice("build", running.id);
  assert.deepEqual(stageOf(viewer.current.entry), {
    kind: "publication",
    publication: ready,
  });
  assert.equal(viewer.current.onLatest, undefined);
});
