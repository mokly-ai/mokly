import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act, renderHook } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import type { ViewSandbox } from "../../data/view-sandboxes";
import { referencePath } from "../../navigation/paths";
import { latestPollIntervalMs, useViewLatest } from "../../viewer/latest";
import { forgetStartedHeads } from "../../viewer/latest-head";

import { branchRow } from "./build-fixtures";
import { publication } from "./fixtures";

/*
 * The newest commit behind the stage, as `viewer-chrome-live-stage.md` gives
 * it: a head that no build gets ready starts its view sandbox, pinned to the
 * head, once for each head for one reader, and only from a visible tab for a
 * reader and a reference that can have one. The offer gets ready with the
 * live screens of that sandbox, and View latest opens the head's commit.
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
    starts: [] as unknown[],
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
      if (request.method === "POST") {
        const body = (await request.json()) as { commit: string };
        state.starts.push(body);
        return Response.json(state.sandbox(body.commit));
      }
      return Response.json(state.sandbox(state.head));
    },
  };
  api.use(http);
  t.after(() => api.eject(http));
  t.after(forgetStartedHeads);
  return state;
}

function mount(t: TestContext, viewSandbox: boolean | undefined = true) {
  const followed: string[] = [];
  const hook = renderHook(() =>
    useViewLatest(
      project,
      { kind: "publication", publication: shown },
      { ref: { kind: "branch", name: "topic" }, viewSandbox },
      { follow: (href) => void followed.push(href), reload: () => undefined },
      false,
    ),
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
    async poll() {
      await act(async () => t.mock.timers.tick(latestPollIntervalMs));
      await settle();
    },
    async read() {
      await act(async () => t.mock.timers.tick(3_000));
      await settle();
    },
  };
}

test("a head that no build gets ready starts its view sandbox once, pinned to it, and View latest opens it when its live screens are ready", async (t) => {
  const api = backend(t);
  const viewer = mount(t);
  await viewer.poll();
  assert.deepEqual(api.starts, [
    { reference: { kind: "branch", name: "topic" }, commit: head },
  ]);
  assert.equal(viewer.hook.result.current.offer?.state, "waiting");
  assert.equal(viewer.hook.result.current.head?.stage.kind, "starting");

  // Serve of the template's CLI is ready before the install ends.
  api.sandbox = (commit) =>
    sandboxAt(commit, { state: "starting", step: "installing", link: ready });
  await viewer.read();
  assert.equal(viewer.hook.result.current.offer?.state, "waiting");

  api.sandbox = (commit) =>
    sandboxAt(commit, { state: "running", step: null, link: ready });
  await viewer.read();
  await viewer.poll();
  const { offer } = viewer.hook.result.current;
  assert.equal(offer?.state, "ready");
  assert.equal(api.starts.length, 1);
  await act(async () => offer?.open?.());
  assert.deepEqual(viewer.followed, [
    referencePath("acme", "web", { kind: "branch", name: "topic" }, head),
  ]);
});

test("a push during the start starts the new head once, and a later viewer starts neither head again", async (t) => {
  const api = backend(t);
  const viewer = mount(t);
  await viewer.poll();
  api.head = pushed;
  await viewer.poll();
  await viewer.poll();
  assert.deepEqual(
    api.starts.map((start) => (start as { commit: string }).commit),
    [head, pushed],
  );
  const later = mount(t);
  await later.poll();
  assert.equal(api.starts.length, 2);
  assert.equal(later.hook.result.current.offer?.state, "waiting");
});

test("a tab hidden when the head is read starts its view sandbox once it is visible", async (t) => {
  const api = backend(t);
  api.hideAfterRead = true;
  const viewer = mount(t);
  await viewer.poll();
  assert.equal(viewer.hook.result.current.offer?.state, "waiting");
  assert.deepEqual(api.starts, []);
  api.hideAfterRead = false;
  api.visibility = "visible";
  await act(
    async () => void document.dispatchEvent(new Event("visibilitychange")),
  );
  await viewer.read();
  assert.deepEqual(api.starts, [
    { reference: { kind: "branch", name: "topic" }, commit: head },
  ]);
});

test("a reader who can have no view sandbox starts none, and the head couldn't get ready", async (t) => {
  const api = backend(t);
  const viewer = mount(t, false);
  await viewer.poll();
  assert.deepEqual(api.starts, []);
  assert.equal(viewer.hook.result.current.offer?.state, "failed");
});
