import "../../dom";
import "../../app-page";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act, renderHook } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";

import { api } from "../../../api/client";
import type { Session } from "../../../api/types";
import { useCommentsReads } from "../../../viewer/comments/use-comments-reads";
import { shownScreen } from "../../data/comment-fixtures";
import { session } from "../../session/fixture";
import { directReviewer } from "../agent-access-fixtures";

const path = "/acme/shop/branches";
const named = "?branch=main&commentThread=0198a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b";

/** The comments of a public project's screen, and what they read. */
function comments(t: TestContext, reader: Session | undefined) {
  const requests: string[] = [];
  const http: Middleware = {
    onRequest({ schemaPath }) {
      requests.push(schemaPath);
      return Response.json({ items: [], nextCursor: null });
    },
  };
  api.use(http);
  t.after(() => api.eject(http));
  const sockets = t.mock.method(globalThis, "WebSocket", function () {
    return Object.assign(new EventTarget(), { close: () => {} });
  });
  window.history.replaceState(null, "", path + named);
  t.after(() => window.history.replaceState(null, "", "/"));
  const entries = new Map<string, never>();
  const shown = {
    reference: { kind: "branch", name: "main" },
    branch: "main",
    pullRequest: null,
    commit: "76d15b689ce73bad1e39aa6323368134c7785b1e",
    agentBranch: false,
  } as const;
  const { result, unmount } = renderHook(() =>
    useCommentsReads({
      session: reader,
      project: directReviewer,
      shown,
      entries: { status: "ready", entries },
      screen: shownScreen,
      pathname: path,
      current: false,
      selectScreen: () => undefined,
    }),
  );
  t.after(unmount);
  return { result, requests, sockets };
}

const settle = () => act(async () => new Promise((done) => setImmediate(done)));

test("a signed-out reader reads no comments, and the address keeps its thread for after Sign in", async (t) => {
  const { result, requests, sockets } = comments(t, undefined);
  await settle();
  assert.equal(result.current.shown, false);
  assert.equal(result.current.thread, undefined);
  assert.deepEqual(requests, []);
  assert.equal(sockets.mock.callCount(), 0);
  assert.equal(window.location.search, named);
});

test("a signed-in reader of the same address probes with the list", async (t) => {
  const { result, requests } = comments(t, session(true));
  await settle();
  assert.equal(result.current.shown, true);
  assert.notEqual(requests.length, 0);
});
