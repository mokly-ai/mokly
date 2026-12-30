import "../../dom";
import "../../app-page";

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, renderHook } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";

import { api } from "../../../api/client";
import { useCommentEntries } from "../../../screens/viewer/comment-entries";
import { useStageSource } from "../../../screens/viewer/stage-source";
import type { StageSourceScope } from "../../../screens/viewer/stage-source";
import type { ViewerCatalogue } from "../../../screens/viewer/viewer-catalogue";
import { useCommentsReads } from "../../../viewer/comments/use-comments-reads";
import { shownCommit } from "../../../viewer/shown-commit";
import { thread } from "../../data/comment-fixtures";
import { directReviewer, directSession } from "../agent-access-fixtures";
import { publication } from "../fixtures";
import { index } from "../panels/palette-fixtures";

const pathname = "/acme/shop/branches";
const id = "0198a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b";
const query = `?branch=main&commentThread=${id}`;
const details = "product/browse/details";
const commit = "a".repeat(40);
const { anchor } = thread();
const step = thread({
  id,
  anchor: { ...anchor, commit, screenPath: details, stepIndex: 1 },
});
const reference = { kind: "branch", name: "main" } as const;
const saved = publication({ headSha: commit });
const stored: StageSourceScope = {
  entry: { kind: "publication", publication: saved },
  publicationRef: reference,
};
const live: StageSourceScope = {
  entry: {
    kind: "view-sandbox",
    reference,
    commit,
    sandbox: {
      kind: "live",
      sandbox: {
        id: "sandbox",
        projectId: directReviewer.id,
        reference,
        commit,
        headSha: commit,
        sandbox: { state: "running", step: null, link: null },
      },
    },
  },
  publicationRef: reference,
};

const settle = () => act(async () => new Promise((done) => setImmediate(done)));

function atLink(t: TestContext, scope: StageSourceScope, screen?: string) {
  const reads: (string | null)[] = [];
  const selected: string[] = [];
  let kept = [step];
  /** Holds the answers for every thread of the reference. */
  let held = Promise.resolve();
  const http: Middleware = {
    async onRequest({ request }) {
      const url = new URL(request.url);
      assert.match(url.pathname, /\/comment-threads$/);
      const path = url.searchParams.get("screenPath");
      reads.push(path);
      const items = path === null || path === details ? kept : [];
      if (path === null) await held;
      return Response.json({ items, nextCursor: null });
    },
  };
  api.use(http);
  t.after(() => api.eject(http));
  t.mock.method(globalThis, "WebSocket", function () {
    return Object.assign(new EventTarget(), { close: () => {} });
  });
  window.history.replaceState(null, "", pathname + query);
  t.after(() => window.history.replaceState(null, "", "/"));

  const hook = renderHook(
    (input: {
      scope: StageSourceScope;
      read: ViewerCatalogue["state"]["read"]["status"];
      screen?: string;
    }) => {
      const source = useStageSource("main", input.scope);
      const entries = useCommentEntries({
        source,
        access: { state: { status: "open" }, retry: () => undefined },
        state: { read: { status: input.read } },
      });
      const shown = source.installed?.scope ?? input.scope;
      const comments = useCommentsReads({
        session: directSession,
        project: directReviewer,
        shown: shownCommit({
          entry: shown.entry,
          reference: shown.publicationRef,
          pullRequest: undefined,
        }),
        entries,
        screen: input.screen ?? screen,
        pathname,
        current: false,
        selectScreen: (path) => selected.push(path),
      });
      return { source, comments, entries };
    },
    { initialProps: { scope, read: "ready" } },
  );
  t.after(hook.unmount);
  function install() {
    const source = hook.result.current.source;
    act(() =>
      source.onSourceChange({
        kind: "installed",
        snapshot: {
          tag: source.tag,
          index,
          source: {},
          readDetail: async () => undefined,
        },
      }),
    );
  }
  const remove = () => {
    kept = [];
  };
  function holdReference() {
    let release = () => {};
    held = new Promise((done) => (release = done));
    return release;
  }
  return { ...hook, install, remove, holdReference, reads, selected };
}

test("a stored home link waits for the index before it routes a thread to its use case", async (t) => {
  const view = atLink(t, stored);
  await settle();
  assert.deepEqual(view.reads, []);
  assert.deepEqual(view.selected, []);
  assert.equal(window.location.search, query);
  view.install();
  await settle();
  assert.deepEqual(view.reads, [null]);
  assert.deepEqual(view.selected, ["tour"]);
  assert.equal(window.location.search, query);
});

test("a live link already on the use case waits before probing or opening its thread", async (t) => {
  const view = atLink(t, live, "tour");
  await settle();
  assert.deepEqual(view.reads, []);
  assert.equal(view.result.current.comments.shown, false);
  view.install();
  await settle();
  assert.deepEqual(view.reads, [null]);
  assert.equal(view.result.current.comments.thread?.id, id);
  assert.deepEqual(view.selected, []);
  assert.equal(window.location.search, query);
});

test("a held index keeps the thread open when the next index fails", async (t) => {
  const view = atLink(t, stored, "tour");
  view.install();
  await settle();
  assert.equal(view.result.current.comments.thread?.id, id);
  view.rerender({ scope: live, read: "failed" });
  await settle();
  assert.equal(view.result.current.entries.status, "ready");
  assert.equal(view.result.current.comments.thread?.id, id);
  assert.deepEqual(view.reads, [null]);
  assert.deepEqual(view.selected, []);
  assert.equal(window.location.search, query);
});

test("a first index failure permits a path-only list and thread route", async (t) => {
  const view = atLink(t, stored, "tour");
  await settle();
  assert.deepEqual(view.reads, []);
  view.rerender({ scope: stored, read: "failed" });
  await settle();
  assert.equal(view.result.current.entries.status, "failed");
  assert.deepEqual(view.reads, ["tour", null]);
  assert.deepEqual(view.selected, [details]);
  assert.equal(window.location.search, query);
});

test("an index that recovers moves an open step thread to its use case", async (t) => {
  const view = atLink(t, stored, details);
  view.rerender({ scope: stored, read: "failed" });
  await settle();
  assert.equal(view.result.current.comments.thread?.id, id);
  view.rerender({ scope: stored, read: "loading" });
  view.install();
  await settle();
  assert.deepEqual(view.selected, ["tour"]);
  assert.equal(window.location.search, query);
  view.rerender({ scope: stored, read: "ready", screen: "tour" });
  await settle();
  assert.equal(view.result.current.comments.thread?.id, id);
  assert.deepEqual(view.selected, ["tour"]);
});

/** A link whose thread opened under its screen, because the index failed. */
async function openedWithoutIndex(t: TestContext) {
  const view = atLink(t, stored, details);
  view.rerender({ scope: stored, read: "failed" });
  await settle();
  assert.equal(view.result.current.comments.thread?.id, id);
  const stage = (read: "loading" | "ready", screen = details) =>
    view.rerender({ scope: stored, read, screen });
  return { ...view, stage };
}

const elsewhere = "product/browse/home";

test("an index that recovers takes no reader back to a screen that they left", async (t) => {
  const left = await openedWithoutIndex(t);
  left.stage("loading");
  left.install();
  left.stage("ready", elsewhere);
  await settle();
  assert.deepEqual(left.selected, []);
  assert.equal(window.location.search, "?branch=main");
});

test("an index that recovers moves no reader who left the screen and came back", async (t) => {
  const back = await openedWithoutIndex(t);
  back.stage("loading");
  back.install();
  back.stage("ready", elsewhere);
  back.stage("ready");
  await settle();
  assert.deepEqual(back.selected, []);
  assert.equal(window.location.search, "?branch=main");
});

test("an index that recovers moves no reader to a deleted thread", async (t) => {
  const view = await openedWithoutIndex(t);
  view.stage("loading");
  view.remove();
  view.install();
  await settle();
  assert.deepEqual(view.selected, []);
  assert.equal(window.location.search, "?branch=main");
});

test("an index that recovers moves no reader who leaves while the thread is searched for", async (t) => {
  const view = await openedWithoutIndex(t);
  const release = view.holdReference();
  view.stage("loading");
  view.install();
  await settle();
  assert.equal(view.reads.at(-1), null);
  view.stage("ready", elsewhere);
  release();
  await settle();
  assert.deepEqual(view.selected, []);
  assert.equal(window.location.search, "?branch=main");
});
