import "../dom";
import "../app-page";

import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { act, renderHook } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import { appOrigin } from "../../config";
import type { ShareLinkInput } from "../../viewer/share-link";

/**
 * The palette's Copy link, which copies the link that Share shows: the link
 * that the app composes from the target and the reader's selection, not the
 * page's own address. The hook reads through the real `useResource`. The API
 * client's middleware records each request, and the clipboard records each
 * write.
 */

/** The operations that the hook sent, in order. */
const sent: string[] = [];
const recording: Middleware = {
  onRequest({ schemaPath }) {
    sent.push(schemaPath);
    throw new Error(`[app/tests] Copy link sent an unanswered ${schemaPath}`);
  },
};

/** The text of each clipboard write. */
const written: string[] = [];
before(() => {
  api.use(recording);
  Object.defineProperty(globalThis.navigator, "clipboard", {
    configurable: true,
    value: {
      writeText: async (text: string) => {
        written.push(text);
      },
    },
  });
});
after(() => api.eject(recording));

const target = "/acme/website/branches/main?commit=abc123";

/** The selection of the whole publication, with no comparison. */
const input: ShareLinkInput = {
  projectId: "project",
  publicationId: "publication",
  target,
  live: false,
  visibility: "private",
  selection: {
    view: "all",
    viewport: "both",
    scheme: "light",
    search: "",
    tags: [],
  },
  defaults: { scheme: "light" },
  comparable: false,
};

test("Copy link copies the link that Share shows, which names the target", async () => {
  const { useShareLinkCopy } = await import("../../viewer/share-link");
  sent.length = 0;
  written.length = 0;
  const { result } = renderHook(() => useShareLinkCopy(input));
  const copy = result.current;
  assert.ok(copy);
  assert.equal(await copy(), true);
  assert.deepEqual(written, [new URL(target, appOrigin).href]);
  assert.notEqual(written[0], window.location.href);
  // The link is composed, so nothing is asked of the API.
  assert.deepEqual(sent, []);
});

test("a press while the address resolves copies nothing", async () => {
  const { useShareLinkCopy } = await import("../../viewer/share-link");
  written.length = 0;
  const { result } = renderHook(() =>
    useShareLinkCopy({ ...input, target: undefined }),
  );
  const copy = result.current;
  assert.ok(copy);
  assert.equal(await copy(), false);
  assert.deepEqual(written, []);
});

test("where the viewer offers no Share, there is no Copy link and nothing is read", async () => {
  const { useShareLinkCopy } = await import("../../viewer/share-link");
  sent.length = 0;
  written.length = 0;
  const { result } = renderHook(() => useShareLinkCopy(undefined));
  await act(async () => undefined);
  assert.equal(result.current, undefined);
  assert.deepEqual(sent, []);
  assert.deepEqual(written, []);
});

test("Copy link names the open thread, and not a thread that only the address names", async () => {
  const { useShareLinkCopy } = await import("../../viewer/share-link");
  written.length = 0;
  const thread = "0198a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b";
  const before = window.location.href;
  window.history.replaceState(
    null,
    "",
    "/acme/website?commentThread=" + thread,
  );
  try {
    const open = renderHook(() => useShareLinkCopy({ ...input, thread }));
    assert.equal(await open.result.current?.(), true);
    const closed = renderHook(() => useShareLinkCopy(input));
    assert.equal(await closed.result.current?.(), true);
    assert.deepEqual(written, [
      new URL(target + "&commentThread=" + thread, appOrigin).href,
      new URL(target, appOrigin).href,
    ]);
  } finally {
    window.history.replaceState(null, "", before);
  }
});
