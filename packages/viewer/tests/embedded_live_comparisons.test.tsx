import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";

import { serveLiveSource } from "../src/index.js";
import { snapshotViewPath } from "../src/navigation/routes.js";

import { flush } from "./data_fakes.js";
import {
  COMPONENT_PATH,
  fakeEmbeddedServe,
  HOME_PATH,
  SELECTION_PATH,
  SERVE_ORIGIN,
} from "./embedded_serve.js";
import { renderEmbeddedServe } from "./embedded_serve_view.js";

test("a live comparison opens and renews a Serve generation and includes credentials on its documents", async (t) => {
  const serve = fakeEmbeddedServe();
  serve.goLive();
  const view = await renderEmbeddedServe(t, serve, {
    credentials: "include",
    defaultSelection: { screenPath: HOME_PATH, viewport: "desktop" },
    live: serveLiveSource({ origin: SERVE_ORIGIN }),
    panelTab: "changes",
    onPanelTabChange: () => undefined,
  });
  const button = within(view.container).getByRole("button", {
    name: "Side by side",
  });
  serve.requests.length = 0;
  await act(async () => {
    fireEvent.click(button);
    await flush();
  });
  await view.select({ viewport: "mobile" });
  const selection = new URL(SELECTION_PATH, SERVE_ORIGIN);
  selection.searchParams.set("path", HOME_PATH);
  const pane = (side: "before" | "after", viewport: "mobile" | "desktop") =>
    new URL(
      snapshotViewPath(side, HOME_PATH, viewport, "light"),
      serve.generation,
    ).href;
  assert.deepEqual(
    serve.requests.map(({ method, url, credentials }) => [
      method,
      url.href,
      credentials,
    ]),
    [
      ["GET", selection.href, "include"],
      ["GET", pane("before", "desktop"), "include"],
      ["GET", pane("after", "desktop"), "include"],
      ["HEAD", serve.generation.href, "include"],
      ["GET", pane("before", "mobile"), "include"],
      ["GET", pane("after", "mobile"), "include"],
    ],
  );
});

test("a live removed screen includes credentials on historical documents and detail renewal", async (t) => {
  const serve = fakeEmbeddedServe();
  serve.goLive();
  const screen = serve.index.removedEntries.find(
    ({ entry }) => entry.kind === "screen",
  );
  assert.ok(screen?.snapshotId && serve.index.comparisonUrl);
  const { path } = screen.entry;
  const { snapshotId } = screen;
  const generation = new URL(serve.index.comparisonUrl, SERVE_ORIGIN);
  const view = await renderEmbeddedServe(t, serve, {
    credentials: "include",
    defaultSelection: { screenPath: path, snapshotId, viewport: "desktop" },
    live: serveLiveSource({ origin: SERVE_ORIGIN }),
  });
  await view.select({ viewport: "mobile" });
  const detail = serve.detailUrl(path, snapshotId).href;
  const pane = (viewport: "mobile" | "desktop") =>
    new URL(snapshotViewPath("before", path, viewport, "light"), generation)
      .href;
  assert.deepEqual(
    serve.requests
      .filter(({ url }) => url.href.startsWith(generation.href))
      .map(({ method, url, credentials }) => [method, url.href, credentials]),
    [
      ["GET", detail, "include"],
      ["GET", pane("desktop"), "include"],
      ["HEAD", detail, "include"],
      ["GET", pane("mobile"), "include"],
    ],
  );
});

test("a URL viewer without a live source keeps Props read-only and comparisons pinned", async (t) => {
  const serve = fakeEmbeddedServe();
  serve.goLive();
  const view = await renderEmbeddedServe(t, serve, {
    defaultSelection: { screenPath: COMPONENT_PATH, viewport: "desktop" },
  });
  const props = view.container.querySelector('[data-inspect-section="props"]');
  assert.match(
    props?.textContent ?? "",
    /Open this catalogue locally to edit props/,
  );
  assert.equal(props?.querySelector("input"), null);
  await view.select({ screenPath: HOME_PATH });
  const buttons = within(view.container);
  act(() => fireEvent.click(buttons.getByRole("tab", { name: "Changes" })));
  await act(async () => {
    fireEvent.click(buttons.getByRole("button", { name: "Side by side" }));
    await flush();
  });
  const documents = serve.requests.filter(({ url }) =>
    url.pathname.endsWith(".html"),
  );
  assert.equal(documents.length, 2);
  assert.deepEqual(
    documents.map(({ credentials }) => credentials),
    ["omit", "omit"],
  );
  assert.equal(
    serve.requests.some(({ url }) => url.pathname === SELECTION_PATH),
    false,
  );
  assert.deepEqual(serve.streams, []);
});
