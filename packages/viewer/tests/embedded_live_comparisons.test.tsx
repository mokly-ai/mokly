import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";

import { currentDocumentPath } from "@mokly/model";

import { assertSameElement } from "../../../tests/helpers/dom_assertions.js";
import { DEPLOYMENT_PATH } from "../src/catalogue/delivery_paths.js";
import { serveLiveSource } from "../src/index.js";
import { snapshotViewPath, viewRoute } from "../src/navigation/routes.js";

import { flush } from "./data_fakes.js";
import {
  COMPONENT_PATH,
  fakeEmbeddedServe,
  HOME_PATH,
  reply,
  SELECTION_PATH,
  SERVE_ORIGIN,
} from "./embedded_serve.js";
import { renderEmbeddedServe } from "./embedded_serve_view.js";

test("the transport follows Serve's selection redirect and renews the live generation", async (t) => {
  const serve = fakeEmbeddedServe();
  serve.goLive();
  const view = await renderEmbeddedServe(t, serve, {
    defaultSelection: { screenPath: HOME_PATH, viewport: "desktop" },
    live: serveLiveSource({ origin: SERVE_ORIGIN }),
    panelTab: "changes",
    onPanelTabChange: () => undefined,
    transport: serve.transport,
  });
  const button = within(view.container).getByRole("button", {
    name: "Side by side",
  });
  serve.requests.length = 0;
  serve.reads.length = 0;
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
      ["GET", serve.generation.href, "include"],
      ["GET", pane("before", "desktop"), "include"],
      ["GET", pane("after", "desktop"), "include"],
      ["GET", serve.generation.href, "include"],
      ["GET", pane("before", "mobile"), "include"],
      ["GET", pane("after", "mobile"), "include"],
    ],
  );
  assert.deepEqual(
    serve.reads.map(({ url, kind }) => [url.href, kind]),
    [
      selection.href,
      pane("before", "desktop"),
      pane("after", "desktop"),
      serve.generation.href,
      pane("before", "mobile"),
      pane("after", "mobile"),
    ].map((href) => [href, "comparison"]),
  );
});

test("the transport carries historical documents and renews the live removed detail", async (t) => {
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
    defaultSelection: { screenPath: path, snapshotId, viewport: "desktop" },
    live: serveLiveSource({ origin: SERVE_ORIGIN }),
    transport: serve.transport,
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
      ["GET", detail, "include"],
      ["GET", pane("mobile"), "include"],
    ],
  );
  assert.deepEqual(
    serve.reads
      .filter(({ url }) => url.href.startsWith(generation.href))
      .map(({ kind }) => kind),
    ["detail", "previous-version", "previous-version", "previous-version"],
  );
});

test("a URL viewer without a live source keeps Props read-only", async (t) => {
  const serve = fakeEmbeddedServe();
  serve.goLive();
  const view = await renderEmbeddedServe(t, serve, {
    defaultSelection: { screenPath: COMPONENT_PATH, viewport: "desktop" },
  });
  const props = view.container.querySelector('[data-selection-tab="props"]');
  assert.match(
    props?.textContent ?? "",
    /Open this catalogue locally to edit props/,
  );
  assertSameElement(props?.querySelector("input"), null);
});

test("a URL viewer without a live source keeps comparisons pinned", async (t) => {
  const serve = fakeEmbeddedServe();
  serve.goLive();
  const view = await renderEmbeddedServe(t, serve, {
    defaultSelection: { screenPath: COMPONENT_PATH, viewport: "desktop" },
  });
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

test("a live source with a pinned index checks deployment and reads Side by side through its transport", async (t) => {
  const serve = fakeEmbeddedServe();
  assert.ok(serve.index.comparisonUrl);
  const generation = new URL(serve.index.comparisonUrl, SERVE_ORIGIN);
  const before = new URL(
    snapshotViewPath("before", HOME_PATH, "desktop", "light"),
    generation,
  );
  const current = new URL(
    currentDocumentPath(viewRoute(HOME_PATH, "desktop", "light")),
    SERVE_ORIGIN,
  );
  const font = new URL("/story.woff2", SERVE_ORIGIN);
  serve.responses.set(before.href, () =>
    reply(
      before,
      200,
      `<!doctype html><style>@font-face{font-family:Story;src:url(${font.href})}</style><p>Before</p>`,
      "text/html",
    ),
  );
  serve.responses.set(font.href, () =>
    reply(font, 200, "a font", "font/woff2"),
  );
  const view = await renderEmbeddedServe(t, serve, {
    defaultSelection: { screenPath: HOME_PATH, viewport: "desktop" },
    live: serveLiveSource({ origin: SERVE_ORIGIN }),
    panelTab: "changes",
    onPanelTabChange() {},
    transport: serve.transport,
  });
  Object.defineProperty(globalThis, "FontFace", {
    configurable: true,
    value: class {
      async load() {
        return this;
      }
    },
  });
  t.after(() => Reflect.deleteProperty(globalThis, "FontFace"));
  serve.reads.length = 0;
  await act(async () => {
    fireEvent.click(
      within(view.container).getByRole("button", { name: "Side by side" }),
    );
    await flush();
  });
  assert.deepEqual(
    serve.reads
      .filter(({ kind }) => kind === "deployment")
      .map(({ url }) => url.href),
    [new URL(DEPLOYMENT_PATH, SERVE_ORIGIN).href],
  );
  assert.deepEqual(
    serve.reads
      .filter(({ kind }) => kind === "comparison")
      .map(({ url }) => url.href)
      .sort(),
    [before.href, current.href].sort(),
  );
  assert.equal(
    serve.requests.some(({ url }) => url.pathname === SELECTION_PATH),
    false,
  );
  assert.equal(serve.streams.length, 0);
  assert.deepEqual(
    serve.reads
      .filter(({ kind }) => kind === "font")
      .map(({ url }) => url.href),
    [font.href],
  );
  assert.equal(
    view.container.querySelectorAll("iframe[data-mokly-comparison-frame]")
      .length,
    2,
  );
});

test("a replaced live deployment reopens the active comparison mode", async (t) => {
  const serve = fakeEmbeddedServe();
  serve.goLive();
  const view = await renderEmbeddedServe(t, serve, {
    defaultSelection: { screenPath: HOME_PATH, viewport: "desktop" },
    live: serveLiveSource({ origin: SERVE_ORIGIN }),
  });
  const viewer = within(view.container);
  const overlay = () => viewer.getByRole("button", { name: "Overlay" });
  act(() => fireEvent.click(viewer.getByRole("tab", { name: "Changes" })));
  await act(async () => {
    fireEvent.click(overlay());
    await flush();
  });
  assert.equal(overlay().getAttribute("aria-pressed"), "true");
  serve.index.deploymentId = "9".repeat(64);
  await view.publish();
  assert.equal(
    viewer
      .queryByRole("button", { name: "Overlay" })
      ?.getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(
    view.container.querySelectorAll("iframe[data-mokly-comparison-frame]")
      .length,
    2,
  );
});
