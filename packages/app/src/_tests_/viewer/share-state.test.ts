import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../../api/errors";
import type { Screen } from "../../api/types";
import type { PagedItems } from "../../data/publications";
import type { Resource } from "../../data/use-resource";
import type { ViewerSelection } from "../../viewer/host";
import { shareLinkState } from "../../viewer/share-state";

const selection: ViewerSelection = {
  screen: "product/start",
  view: "all",
  viewport: "both",
  scheme: "light",
  search: "",
  tags: [],
};
const screen: Screen = {
  path: "product/start",
  title: "Start",
  views: [{ viewport: "desktop", colorScheme: "light" }],
};
const failure = new ApiError({
  code: "unavailable",
  reason: "operation-unavailable",
  message: "Screens could not load.",
  requestId: "request-1",
  status: 503,
});
const commit = "76d15b689ce73bad1e39aa6323368134c7785b1e";
const target = `/acme/shop/branches/topic?commit=${commit}`;
const origin = "https://app.example";
const input = {
  target,
  origin,
  live: false,
  comparable: true,
  selection,
  visibility: "public" as const,
  defaults: { scheme: "light" as const, publication: true },
};

/** The end of the address of the one listed screen. */
const start = "/screens/product/start";

function link(query: string, screenEnd = "") {
  return `${origin}/acme/shop/branches/topic${screenEnd}?commit=${commit}${query}`;
}

test("Share waits while selected-screen membership loads", () => {
  const result = shareLinkState({ ...input, walk: { status: "loading" } });
  assert.equal(result.screen, undefined);
  assert.equal(result.link, undefined);
});

test("Share waits while the address resolves", () => {
  const result = shareLinkState({
    ...input,
    target: undefined,
    walk: { status: "ready", value: { items: [screen], truncated: false } },
  });
  assert.equal(result.link, undefined);
});

test("a loaded screen adds its screen and its view to the reference at its commit", () => {
  for (const { scheme, query } of [
    { scheme: "light", query: "" },
    { scheme: "dark", query: "&scheme=light" },
  ] as const) {
    const result = shareLinkState({
      ...input,
      selection: { ...selection, scheme },
      walk: { status: "ready", value: { items: [screen], truncated: false } },
    });
    assert.equal(result.screen, "product/start");
    assert.deepEqual(result.link, {
      url: link(query, start),
      access: "public",
    });
  }
});

test("failed or capped screen membership links only the supported selection", () => {
  const cases: {
    name: string;
    walk: Resource<PagedItems<Screen>>;
    query: string;
    path?: string;
  }[] = [
    { name: "failed", walk: { status: "error", error: failure }, query: "" },
    {
      name: "capped with selection",
      walk: { status: "ready", value: { items: [screen], truncated: true } },
      query: "",
      path: start,
    },
    {
      name: "capped without selection",
      walk: { status: "ready", value: { items: [], truncated: true } },
      query: "",
    },
  ];
  for (const { name, walk, query, path } of cases) {
    const before = structuredClone(selection);
    const result = shareLinkState({ ...input, walk });
    assert.equal(result.link?.url, link(query, path), name);
    assert.deepEqual(selection, before, name);
  }
});

test("sharing a whole catalogue does not wait for screen membership", () => {
  for (const change of [
    { comparable: false },
    { selection: { ...selection, screen: undefined } },
  ]) {
    const result = shareLinkState({
      ...input,
      ...change,
      walk: { status: "loading" },
    });
    assert.deepEqual(result.link, { url: link(""), access: "public" });
  }
});

test("live screens link the screen that the address names without a screen list", () => {
  const result = shareLinkState({
    ...input,
    target: "/acme/shop/branches/topic",
    live: true,
    comparable: false,
    visibility: "private",
    walk: { status: "loading" },
  });
  assert.equal(result.screen, "product/start");
  assert.deepEqual(result.link, {
    url: `${origin}/acme/shop/branches/topic/screens/product/start`,
    access: "members",
  });
});

test("while a thread is open, the link names it beside the screen", () => {
  const result = shareLinkState({
    ...input,
    walk: { status: "ready", value: { items: [screen], truncated: false } },
    thread: "0198a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b",
  });
  assert.equal(
    result.link?.url,
    link("&thread=0198a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b", start),
  );
});
