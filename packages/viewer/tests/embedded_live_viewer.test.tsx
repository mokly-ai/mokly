import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";

import { assertSameElement } from "../../../tests/helpers/dom_assertions.js";
import {
  EVENTS_PATH,
  LIVE_PATH,
  removedEntryDetailPath,
} from "../src/catalogue/delivery_paths.js";
import {
  MoklyViewer,
  serveLiveSource,
  type ViewerError,
} from "../src/index.js";

import { flush } from "./data_fakes.js";
import {
  COMPONENT_FAMILY,
  COMPONENT_PATH,
  DETAILS_PATH,
  editableEmbeddedServe,
  fakeEmbeddedServe,
  HOME_PATH,
  INDEX_URL,
  json,
  RENDER_PATH,
  SERVE_ORIGIN,
} from "./embedded_serve.js";
import { renderEmbeddedServe } from "./embedded_serve_view.js";
import { openPropsTab } from "./props_tab.js";

test("the embedded viewer reads the live descriptor and sends edited props with the render token", async (t) => {
  const serve = editableEmbeddedServe(5);
  const { reads } = serve;
  const view = await renderEmbeddedServe(t, serve, {
    transport: serve.transport,
    defaultSelection: { screenPath: COMPONENT_PATH, viewport: "desktop" },
    live: serveLiveSource({ origin: SERVE_ORIGIN }),
    panelTab: "inspect",
    onPanelTabChange() {},
  });
  assert.deepEqual(reads.map(({ kind, url }) => [kind, url.href]).sort(), [
    ["detail", serve.detailUrl(COMPONENT_FAMILY).href],
    ["events", new URL(EVENTS_PATH, SERVE_ORIGIN).href],
    ["index", INDEX_URL],
    ["live", new URL(LIVE_PATH, SERVE_ORIGIN).href],
  ]);
  assert.ok(reads.every((read) => read.signal instanceof AbortSignal));
  assert.ok(
    reads.every(
      (read) => !("method" in read || "body" in read || "headers" in read),
    ),
  );
  openPropsTab(view.container);
  const field = within(view.container).getByRole("checkbox", {
    name: "Active",
  });
  await act(async () => {
    fireEvent.click(field);
    await flush();
  });
  const renders = serve.requests.filter(({ method }) => method === "POST");
  assert.equal(reads.at(-1)?.kind, "render");
  assert.deepEqual(
    renders.map(({ url, credentials, headers }) => [
      url.href,
      credentials,
      headers.get("x-mokly-render-token"),
      headers.get("content-type"),
    ]),
    [
      [
        new URL(RENDER_PATH, SERVE_ORIGIN).href,
        "include",
        "token",
        "application/json",
      ],
    ],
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
  await view.publish(3);

  assert.match(view.container.textContent, /Home after publication/);
  assert.ok(frame);
  assertSameElement(view.container.querySelector("[data-mokly-shell]"), shell);
  assertSameElement(view.container.querySelector("iframe"), frame);
  assert.equal(
    serve.requests.filter(({ url }) => url.href === INDEX_URL).length,
    2,
  );
  assert.deepEqual(
    serve.requests
      .filter(({ url }) => url.pathname === `/${EVENTS_PATH}`)
      .map(({ method, credentials }) => [method, credentials]),
    [["GET", "omit"]],
  );
  assert.deepEqual(
    [...new Set(serve.requests.map(({ credentials }) => credentials))],
    ["omit"],
  );
});

for (const discoveredBy of ["stream", "refresh", "detail"] as const) {
  test(`another Serve deployment found by ${discoveredBy} preserves the reader's selection`, async (t) => {
    const serve = fakeEmbeddedServe();
    const errors: ViewerError[] = [];
    serve.goLive(4);
    const view = await renderEmbeddedServe(t, serve, {
      defaultSelection: { screenPath: HOME_PATH },
      live: serveLiveSource({ origin: SERVE_ORIGIN }),
      onError: (error) => errors.push(error),
    });
    if (discoveredBy !== "detail")
      await view.select({ screenPath: DETAILS_PATH, viewport: "mobile" });
    const shell = view.container.querySelector("[data-mokly-shell]");
    const details = serve.index.screens.find(
      ({ path }) => path === DETAILS_PATH,
    );
    assert.ok(details);
    details.title = "Details after restart";
    const installed = serve.index.deploymentId;
    serve.index.deploymentId = "4".repeat(64);
    serve.index.revision = 5;
    if (discoveredBy === "detail") {
      await view.select({ screenPath: DETAILS_PATH, viewport: "mobile" });
    } else {
      await view.publish(
        serve.index.revision,
        discoveredBy === "stream" ? serve.index.deploymentId : installed,
      );
    }

    assert.equal(
      serve.requests.filter(({ url }) => url.href === INDEX_URL).length,
      discoveredBy === "stream" ? 2 : 3,
    );
    assert.notEqual(view.container.querySelector("[data-mokly-shell]"), shell);
    assert.equal(serve.streams[0]?.closed, true);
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
}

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
  await view.publish(serve.index.revision);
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

for (const scenario of ["before navigation", "during refresh"] as const) {
  test(`a live removed detail uses the index generation after Serve publishes ${scenario}`, async (t) => {
    const serve = fakeEmbeddedServe();
    serve.goLive();
    const record = serve.index.removedEntries.find(
      ({ entry }) => entry.kind === "screen",
    );
    assert.ok(record?.snapshotId);
    const { snapshotId } = record;
    const { path } = record.entry;
    const detail = serve.details.removed[snapshotId];
    assert.ok(detail && serve.index.comparisonUrl);
    const opening = serve.index.comparisonUrl;
    const urlFor = (generation: string) =>
      new URL(removedEntryDetailPath(generation, path), SERVE_ORIGIN);
    const errors: ViewerError[] = [];
    const view = await renderEmbeddedServe(t, serve, {
      live: serveLiveSource({ origin: SERVE_ORIGIN }),
      defaultSelection:
        scenario === "during refresh"
          ? { screenPath: path, snapshotId }
          : { screenPath: HOME_PATH },
      onError: (error) => errors.push(error),
    });
    const accepted =
      scenario === "during refresh"
        ? opening.replace(/[^/]+\/$/, "refresh/")
        : opening;
    const later = opening.replace(/[^/]+\/$/, "later/");
    const acceptedUrl = urlFor(accepted);
    serve.responses.set(acceptedUrl.href, () => json(acceptedUrl, detail));
    serve.responses.set(urlFor(later).href, () =>
      json(urlFor(later), { ...detail, detailId: "8".repeat(64) }),
    );
    serve.requests.length = 0;
    if (scenario === "during refresh") {
      const publication = {
        ...serve.index,
        revision: 2,
        comparisonUrl: accepted,
      };
      serve.responses.set(INDEX_URL, () => {
        serve.index.comparisonUrl = later;
        return json(new URL(INDEX_URL), publication);
      });
      await view.publish(2);
    } else {
      serve.index.comparisonUrl = later;
      await view.select({ screenPath: path, snapshotId });
    }
    assert.deepEqual(
      serve.requests
        .filter(
          ({ url }) =>
            url.href === acceptedUrl.href || url.href === urlFor(later).href,
        )
        .map(({ url }) => url.href),
      [acceptedUrl.href],
    );
    assert.match(
      view.container.querySelector("main")?.textContent ?? "",
      /Retired/i,
    );
    assert.deepEqual(errors, []);
  });
}
