import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";

import { EVENTS_PATH, LIVE_PATH } from "../src/catalogue/delivery_paths.js";
import {
  MoklyViewer,
  serveLiveSource,
  type ViewerError,
} from "../src/index.js";

import { flush } from "./data_fakes.js";
import {
  COMPONENT_PATH,
  DETAILS_PATH,
  editableEmbeddedServe,
  fakeEmbeddedServe,
  HOME_PATH,
  INDEX_URL,
  RENDER_PATH,
  SERVE_ORIGIN,
} from "./embedded_serve.js";
import { renderEmbeddedServe } from "./embedded_serve_view.js";

test("the embedded viewer reads the live descriptor and sends edited props with the render token", async (t) => {
  const serve = editableEmbeddedServe(5);
  const view = await renderEmbeddedServe(t, serve, {
    credentials: "include",
    defaultSelection: { screenPath: COMPONENT_PATH, viewport: "desktop" },
    live: serveLiveSource({ origin: SERVE_ORIGIN }),
  });
  assert.deepEqual(
    serve.requests
      .filter(({ url }) => url.pathname === `/${LIVE_PATH}`)
      .map(({ url, credentials }) => [url.href, credentials]),
    [[new URL(LIVE_PATH, SERVE_ORIGIN).href, "include"]],
  );
  assert.deepEqual(
    serve.streams.map(({ url, init }) => [String(url), init?.withCredentials]),
    [[new URL(EVENTS_PATH, SERVE_ORIGIN).href, true]],
  );
  const field = within(view.container).getByRole("checkbox", {
    name: "Active",
  });
  await act(async () => {
    fireEvent.click(field);
    await flush();
  });
  const renders = serve.requests.filter(({ method }) => method === "POST");
  assert.deepEqual(
    renders.map(({ url, credentials, headers }) => [
      url.href,
      credentials,
      headers.get("x-mokly-render-token"),
    ]),
    [[new URL(RENDER_PATH, SERVE_ORIGIN).href, "include", "token"]],
  );
  const body: unknown = JSON.parse(String(renders[0]?.body));
  assert.partialDeepStrictEqual(body, {
    entryPath: COMPONENT_PATH,
    viewport: "desktop",
    colorScheme: "light",
    revision: 5,
    overrides: { active: { kind: "set", value: true } },
  });
});

test("a live publication refreshes an embedded URL viewer in place", async (t) => {
  const serve = fakeEmbeddedServe();
  serve.goLive(2);
  const view = await renderEmbeddedServe(t, serve, {
    defaultSelection: { screenPath: HOME_PATH },
    live: serveLiveSource({ origin: SERVE_ORIGIN }),
  });
  const shell = view.container.querySelector("[data-mokly-shell]");
  const frame = view.container.querySelector("iframe");
  const home = serve.index.screens.find(({ path }) => path === HOME_PATH);
  assert.ok(home);
  home.title = "Home after publication";
  serve.index.revision = 3;
  await act(async () => {
    serve.streams[0]?.send(3, serve.index.deploymentId);
    await flush();
  });

  assert.match(view.container.textContent, /Home after publication/);
  assert.ok(frame);
  assert.equal(view.container.querySelector("[data-mokly-shell]"), shell);
  assert.equal(view.container.querySelector("iframe"), frame);
  assert.equal(
    serve.requests.filter(({ url }) => url.href === INDEX_URL).length,
    2,
  );
  assert.deepEqual(
    serve.streams.map(({ init }) => init?.withCredentials),
    [false],
  );
  assert.deepEqual(
    [...new Set(serve.requests.map(({ credentials }) => credentials))],
    ["omit"],
  );
});

test("another Serve deployment remounts the catalogue at the selection the reader made", async (t) => {
  const serve = fakeEmbeddedServe();
  const errors: ViewerError[] = [];
  serve.goLive(4);
  const view = await renderEmbeddedServe(t, serve, {
    defaultSelection: { screenPath: HOME_PATH },
    live: serveLiveSource({ origin: SERVE_ORIGIN }),
    onError: (error) => errors.push(error),
  });
  await view.select({ screenPath: DETAILS_PATH, viewport: "mobile" });
  const shell = view.container.querySelector("[data-mokly-shell]");
  const details = serve.index.screens.find(({ path }) => path === DETAILS_PATH);
  assert.ok(details);
  details.title = "Details after restart";
  serve.index.deploymentId = "4".repeat(64);
  serve.index.revision = 1;
  await act(async () => {
    serve.streams[0]?.send(1, serve.index.deploymentId);
    await flush();
  });

  assert.equal(
    serve.requests.filter(({ url }) => url.href === INDEX_URL).length,
    2,
  );
  assert.notEqual(view.container.querySelector("[data-mokly-shell]"), shell);
  assert.equal(serve.streams[0]?.readyState, 2);
  assert.equal(serve.streams.length, 2);
  assert.match(
    view.container.querySelector("main")?.textContent ?? "",
    /Details after restart/,
  );
  assert.deepEqual(
    [...view.container.querySelectorAll("iframe")]
      .filter((frame) => !frame.closest("[hidden]"))
      .map((frame) => frame.title),
    ["Details after restart — mobile — light"],
  );
  assert.deepEqual(errors, []);
});

test("a Serve restart keeps the exact selection when its historical record is gone", async (t) => {
  const serve = fakeEmbeddedServe();
  const errors: ViewerError[] = [];
  serve.goLive();
  const record = serve.index.removedEntries.find(
    ({ entry }) => entry.kind === "screen",
  );
  assert.ok(record?.snapshotId);
  const view = await renderEmbeddedServe(t, serve, {
    defaultSelection: {
      screenPath: record.entry.path,
      snapshotId: record.snapshotId,
    },
    live: serveLiveSource({ origin: SERVE_ORIGIN }),
    onError: (error) => errors.push(error),
  });
  serve.index.removedEntries = [];
  serve.index.deploymentId = "9".repeat(64);
  await act(async () => {
    serve.streams[0]?.send(serve.index.revision, serve.index.deploymentId);
    await flush();
  });
  assert.match(view.container.textContent, /Item not found/);
  assert.match(view.container.textContent, /product\/browse\/home\/retired/);
  assert.deepEqual(errors, []);
});

test("an index on a different origin shows the failed root and reports a catalogue error", async (t) => {
  const serve = fakeEmbeddedServe();
  const errors: ViewerError[] = [];
  await renderEmbeddedServe(t, serve, {
    live: serveLiveSource({ origin: "https://elsewhere.example" }),
    onError: (error) => errors.push(error),
  }).then(({ container }) => {
    assert.match(
      container.querySelector('[role="alert"]')?.textContent ?? "",
      /catalogue/i,
    );
  });
  assert.deepEqual(
    errors.map(({ code }) => code),
    ["catalogue"],
  );
  assert.deepEqual(serve.requests, []);
  assert.deepEqual(serve.streams, []);
});

test("an object index with a live source shows the failed catalogue state", () => {
  const serve = fakeEmbeddedServe();
  const props = {
    index: serve.index,
    baseUrl: SERVE_ORIGIN,
    detail: serve.detailUrl,
    live: serveLiveSource({ origin: SERVE_ORIGIN }),
  };
  const markup = renderToStaticMarkup(<MoklyViewer {...props} />);
  assert.match(markup, /role="alert".*The catalogue could not be loaded/);
});
