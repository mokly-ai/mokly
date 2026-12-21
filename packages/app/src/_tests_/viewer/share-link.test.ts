import "../dom";

import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { act, renderHook, waitFor } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import type { ShareLink } from "../../api/types";
import type { ShareLinkInput } from "../../viewer/share-link";

/**
 * The palette's Copy link, which copies the link that Share shows: the link
 * that the API mints for the reader's selection, not the page's own address.
 * The hook reads through the real `useResource` and `getShareLink`. The API
 * client's middleware answers the link and records each request, and the
 * clipboard records each write.
 */

const link: ShareLink = {
  url: "https://app.example.test/acme/website/publication",
  access: "members",
};

/** The operations that the hook sent, in order. */
const sent: string[] = [];
const answering: Middleware = {
  onRequest({ schemaPath }) {
    sent.push(schemaPath);
    if (schemaPath.endsWith("/share"))
      return new Response(JSON.stringify(link), {
        headers: { "content-type": "application/json" },
      });
    throw new Error(`[app/tests] Copy link sent an unanswered ${schemaPath}`);
  },
};

/** The text of each clipboard write. */
const written: string[] = [];
before(() => {
  api.use(answering);
  Object.defineProperty(globalThis.navigator, "clipboard", {
    configurable: true,
    value: {
      writeText: async (text: string) => {
        written.push(text);
      },
    },
  });
});
after(() => api.eject(answering));

/** The selection of the whole publication, with no comparison. */
const input: ShareLinkInput = {
  projectId: "project",
  publicationId: "publication",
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

test("Copy link copies the link that Share shows, once the API answers it", async () => {
  const { useShareLinkCopy } = await import("../../viewer/share-link");
  sent.length = 0;
  written.length = 0;
  const { result } = renderHook(() => useShareLinkCopy(input));
  // Before the link is answered, a press copies nothing.
  const early = result.current;
  assert.ok(early);
  assert.equal(await early(), false);
  assert.deepEqual(written, []);
  await waitFor(() => assert.equal(sent.length, 1));
  await waitFor(async () => assert.equal(await result.current?.(), true));
  assert.deepEqual(written, [link.url]);
  assert.notEqual(written[0], window.location.href);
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
