import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act, renderHook } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import { liveClient } from "../../data/live-client";
import type {
  ViewSandbox,
  ViewSandboxPreparation,
} from "../../data/view-sandboxes";
import { referencePath } from "../../navigation/paths";
import { latestPollIntervalMs, useViewLatest } from "../../viewer/latest";

import { branchRow } from "./build-fixtures";
import { publication } from "./fixtures";

/*
 * The newest commit behind the stage, as `viewer-chrome-live-stage.md` gives
 * it: each visible viewer asks the server to prepare the head and follows
 * its record without reporting a reader. View latest opens the head's commit.
 */

const shown = publication({ id: "p1", branch: "topic" });
const head = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";
const pushed = "b2c3d4e5f60718293a4b5c6d7e8f9012345678a1";
const ready = { id: "link", online: true, serve: "ready" } as const;
const project = {
  id: "proj",
  workspaceSlug: "acme",
  slug: "web",
  repositoryConnected: true,
  publishingAllowed: true,
};

function sandboxAt(
  commit: string,
  sandbox: ViewSandbox["sandbox"],
): ViewSandbox {
  return {
    id: "head-" + commit.slice(0, 4),
    projectId: "proj",
    reference: { kind: "branch", name: "topic" },
    commit,
    headSha: commit,
    sandbox,
  };
}

function backend(t: TestContext) {
  const state = {
    head,
    sandbox: (commit: string) =>
      sandboxAt(commit, { state: "starting", step: "cloning", link: null }),
    requests: [] as { mode: string | null; body: { commit: string } }[],
    reads: [] as string[],
    outcome: "sandbox" as ViewSandboxPreparation["outcome"],
    refused: false,
    visibility: "visible" as DocumentVisibilityState,
    hideAfterRead: false,
  };
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout"] });
  t.mock.getter(document, "visibilityState", () => state.visibility);
  const http: Middleware = {
    async onRequest({ request, schemaPath }) {
      if (schemaPath.endsWith("/branches"))
        return Response.json({
          items: [branchRow("topic", { headSha: state.head })],
          nextCursor: null,
        });
      if (schemaPath.endsWith("/publications")) {
        state.visibility = state.hideAfterRead ? "hidden" : state.visibility;
        return Response.json({ items: [], nextCursor: null });
      }
      if (schemaPath === "/v1/projects/{projectId}/view-sandboxes") {
        const body = (await request.json()) as { commit: string };
        const mode = new URL(request.url).searchParams.get("mode");
        state.requests.push({ mode, body });
        if (state.refused) return new Response(null, { status: 503 });
        const { outcome } = state;
        return Response.json(
          outcome === "sandbox"
            ? { outcome, sandbox: state.sandbox(body.commit) }
            : { outcome },
        );
      }
      assert.equal(
        schemaPath,
        "/v1/projects/{projectId}/view-sandboxes/{viewSandboxId}",
      );
      state.reads.push(request.url);
      return Response.json(state.sandbox(state.head));
    },
  };
  api.use(http);
  t.after(() => api.eject(http));
  return state;
}

function mount(t: TestContext, viewSandbox: boolean | undefined = true) {
  const followed: string[] = [];
  const hook = renderHook(
    ({ noticed }) =>
      useViewLatest(
        project,
        { kind: "publication", publication: shown },
        { ref: { kind: "branch", name: "topic" }, viewSandbox },
        { follow: (href) => void followed.push(href), reload: () => undefined },
        noticed,
      ),
    { initialProps: { noticed: false } },
  );
  t.after(hook.unmount);
  const settle = () =>
    act(async () => {
      for (let turn = 0; turn < 4; turn += 1)
        await new Promise((done) => setImmediate(done));
    });
  return {
    hook,
    followed,
    async tick(ms = latestPollIntervalMs) {
      await act(async () => t.mock.timers.tick(ms));
      await settle();
    },
  };
}

test("a head that no build gets ready starts its view sandbox once, pinned to it, and View latest opens it when its live screens are ready", async (t) => {
  const api = backend(t);
  const viewer = mount(t);
  await viewer.tick();
  assert.deepEqual(api.requests, [
    {
      mode: "background",
      body: { reference: { kind: "branch", name: "topic" }, commit: head },
    },
  ]);
  assert.equal(viewer.hook.result.current.offer?.state, "waiting");
  assert.equal(viewer.hook.result.current.head?.stage.kind, "starting");

  // Serve of the template's CLI is ready before the install ends.
  api.sandbox = (commit) =>
    sandboxAt(commit, { state: "starting", step: "installing", link: ready });
  await viewer.tick(3_000);
  assert.equal(viewer.hook.result.current.offer?.state, "waiting");

  api.sandbox = (commit) =>
    sandboxAt(commit, { state: "running", step: null, link: ready });
  await viewer.tick(3_000);
  await viewer.tick();
  const { offer } = viewer.hook.result.current;
  assert.equal(offer?.state, "ready");
  assert.equal(api.requests.length, 1);
  await act(async () => offer?.open?.());
  assert.deepEqual(viewer.followed, [
    referencePath("acme", "web", { kind: "branch", name: "topic" }, head),
  ]);
});

test("another head replaces the prior observation and each mount follows the record it gets", async (t) => {
  const api = backend(t);
  const viewer = mount(t);
  await viewer.tick();
  api.head = pushed;
  await viewer.tick();
  await viewer.tick();
  assert.deepEqual(
    api.requests.map(({ body }) => body.commit),
    [head, pushed],
  );
  viewer.hook.unmount();
  const later = mount(t);
  await later.tick();
  assert.deepEqual(
    api.requests.map(({ body }) => body.commit),
    [head, pushed, pushed],
  );
  assert.equal(later.hook.result.current.offer?.state, "waiting");

  api.outcome = "waiting";
  api.sandbox = (commit) =>
    sandboxAt(commit, { state: "running", step: null, link: ready });
  await later.tick(3_000);
  assert.equal(later.hook.result.current.offer?.state, "ready");
  assert.equal(api.requests.length, 3);
});

test("gaining live notices keeps following the record without preparing it again", async (t) => {
  const api = backend(t);
  const subscribe = t.mock.method(
    liveClient,
    "subscribe",
    () => () => undefined,
  );
  const viewer = mount(t);
  await viewer.tick();
  viewer.hook.rerender({ noticed: true });
  await viewer.tick(3_000);
  assert.equal(subscribe.mock.callCount(), 1);
  assert.equal(api.requests.length, 1);
  assert.equal(api.reads.length, 1);
});

test("with an open socket, the reads of the head's view sandbox end once its live screens are ready", async (t) => {
  const api = backend(t);
  const live = t.mock.method(liveClient, "subscribe", () => () => undefined);
  const viewer = mount(t);
  await viewer.tick();
  viewer.hook.rerender({ noticed: true });
  const [call] = live.mock.calls;
  await act(async () => call?.arguments[1]?.onState?.("up"));
  api.sandbox = (commit) =>
    sandboxAt(commit, { state: "running", step: null, link: ready });
  await viewer.tick(3_000);
  assert.equal(viewer.hook.result.current.offer?.state, "ready");
  const reads = api.reads.length;
  await viewer.tick(600_000);
  assert.equal(api.reads.length, reads);
});

test("a tab hidden when the head is read starts its view sandbox once it is visible", async (t) => {
  const api = backend(t);
  api.hideAfterRead = true;
  const viewer = mount(t);
  await viewer.tick();
  assert.equal(viewer.hook.result.current.offer?.state, "waiting");
  assert.deepEqual(api.requests, []);
  api.hideAfterRead = false;
  api.visibility = "visible";
  await act(
    async () => void document.dispatchEvent(new Event("visibilitychange")),
  );
  await viewer.tick(3_000);
  assert.deepEqual(api.requests, [
    {
      mode: "background",
      body: { reference: { kind: "branch", name: "topic" }, commit: head },
    },
  ]);
});

test("the server says when to wait or show failure, even with view sandboxes disabled", async (t) => {
  const api = backend(t);
  api.outcome = "waiting";
  const viewer = mount(t, false);
  await viewer.tick();
  assert.equal(viewer.hook.result.current.offer?.state, "waiting");
  assert.equal(viewer.hook.result.current.head, undefined);
  assert.equal(api.requests.length, 1);
  assert.deepEqual(api.reads, []);

  api.outcome = "failed";
  await viewer.tick();
  assert.equal(viewer.hook.result.current.offer?.state, "failed");
  assert.equal(api.requests.length, 2);
  assert.deepEqual(api.reads, []);
  await act(async () => viewer.hook.result.current.offer?.open?.());
  assert.deepEqual(viewer.followed, [
    referencePath("acme", "web", { kind: "branch", name: "topic" }, head),
  ]);
});

test("a paused record offers its exact commit without resume or fast reads", async (t) => {
  const api = backend(t);
  api.sandbox = (commit) =>
    sandboxAt(commit, { state: "paused", step: null, link: null });
  const viewer = mount(t);
  await viewer.tick();
  assert.equal(viewer.hook.result.current.offer?.state, "ready");
  await viewer.tick(3_000);
  assert.deepEqual(api.reads, []);
  await viewer.tick(57_000);
  assert.equal(api.reads.length, 1);
  assert.equal(api.requests.length, 1);
  await act(async () => viewer.hook.result.current.offer?.open?.());
  assert.deepEqual(viewer.followed, [
    referencePath("acme", "web", { kind: "branch", name: "topic" }, head),
  ]);
});

test("a paused record that follows a refused preparation offers its commit", async (t) => {
  const api = backend(t);
  api.refused = true;
  api.sandbox = (commit) =>
    sandboxAt(commit, { state: "paused", step: null, link: null });
  const viewer = mount(t);
  await viewer.tick();
  assert.equal(viewer.hook.result.current.offer?.state, "failed");

  api.refused = false;
  await viewer.tick();
  assert.equal(viewer.hook.result.current.offer?.state, "ready");
});
