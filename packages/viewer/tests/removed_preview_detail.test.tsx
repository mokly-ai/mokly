import assert from "node:assert/strict";
import test from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, fireEvent, render } from "@testing-library/react";

import type { ComparisonEnvironment } from "../src/shell/comparison_context.js";
import { RemovedPreviewStage } from "../src/shell/previews.js";
import { routeFromUrl } from "../src/shell/routes.js";
import { ShellStoreProvider } from "../src/shell/store.js";

import { detailFileFixture, indexFixture } from "./catalogue_reader_fixture.js";
import { FakeDataSource, flush } from "./data_fakes.js";
import { unregisterDom } from "./dom_teardown.js";

/**
 * Give each document `fonts`, as each browser document has: a previous
 * version's frame forwards its document's canvas input, whose listener reads
 * it, and happy-dom gives a document none. A frame's document shares the
 * prototype that this stub extends.
 */
function stubDocumentFonts(): void {
  const prototype: object = Object.getPrototypeOf(
    Object.getPrototypeOf(document),
  );
  if ("fonts" in prototype) return;
  const sets = new WeakMap<object, EventTarget>();
  Object.defineProperty(prototype, "fonts", {
    configurable: true,
    get(this: object) {
      const known = sets.get(this);
      if (known) return known;
      const created = new EventTarget();
      sets.set(this, created);
      return created;
    },
  });
}

test("a rejected removed detail shows no preview and Try again requests the route detail again", async (t) => {
  const index = indexFixture();
  const record = index.removedEntries.find(
    (item) => item.entry.kind === "screen",
  );
  assert.ok(record?.snapshotId);
  const request = { path: record.entry.path, snapshotId: record.snapshotId };
  const detail = detailFileFixture(request);
  const rejected = { ...detail, detailId: "f".repeat(64) };
  const origin = "https://catalogue.test";
  const url = `${origin}/view/${request.path}/?snapshot=${request.snapshotId}`;
  GlobalRegistrator.register({ url });
  stubDocumentFonts();
  const source = new FakeDataSource();
  const requests: string[] = [];
  const environment: ComparisonEnvironment = {
    baseUrl: origin,
    delivery: () => ({ kind: "pinned", comparisonUrl: index.comparisonUrl }),
    fetch: async (input) => {
      const address = String(input);
      requests.push(address);
      const response = address.endsWith(".json")
        ? Response.json(rejected)
        : new Response(
            "<!doctype html><html><head></head><body>Previous</body></html>",
            {
              headers: { "content-type": "text/html" },
            },
          );
      Object.defineProperty(response, "url", { value: address });
      return response;
    },
  };
  const view = render(
    <ShellStoreProvider
      comparisonEnvironment={environment}
      context={{ embedded: true }}
      index={index}
      interactive
      route={(catalogue) => routeFromUrl(catalogue, new URL(url))}
      source={source}
    >
      <RemovedPreviewStage
        data={{
          path: request.path,
          kind: "screen",
          title: record.entry.title,
          catalogueIdentity: index.identity.id,
          snapshotId: request.snapshotId,
          published: { kind: "screen" },
        }}
      />
    </ShellStoreProvider>,
  );
  t.after(async () => {
    view.unmount();
    await unregisterDom();
  });
  assert.match(view.container.textContent, /Loading previous version/);
  await act(async () => {
    source.detail(request.path, request.snapshotId).resolve(rejected);
    await flush();
  });
  assert.equal(
    view.container.querySelector("h2")?.textContent,
    "Previous version unavailable",
  );
  assert.equal(view.container.querySelector("iframe"), null);
  assert.deepEqual(source.detailFailures, [request]);
  assert.deepEqual([...requests], []);
  fireEvent.click(view.getByRole("button", { name: "Try again" }));
  assert.deepEqual(
    source.details.map((item) => item.input),
    [request, request],
  );
  assert.match(view.container.textContent, /Loading previous version/);
  await act(async () => {
    source.detail(request.path, request.snapshotId).resolve(detail);
    await flush();
  });
  assert.ok(view.container.querySelector("iframe[data-mokly-preview-frame]"));
  assert.equal(requests.length, detail.entries[0]!.views.length);
  for (const address of requests)
    assert.ok(
      address.startsWith(`${origin}/${index.comparisonUrl}snapshots/before/`),
      address,
    );
});

test("a page keeps its preview metadata request when the routed detail arrives", async (t) => {
  const index = indexFixture();
  const record = index.removedEntries.find(
    (item) => item.entry.kind === "page",
  );
  assert.ok(record?.snapshotId);
  const request = { path: record.entry.path, snapshotId: record.snapshotId };
  const origin = "https://catalogue.test";
  const url = `${origin}/view/${request.path}/?snapshot=${request.snapshotId}`;
  GlobalRegistrator.register({ url });
  const source = new FakeDataSource();
  const requests: string[] = [];
  const environment: ComparisonEnvironment = {
    baseUrl: origin,
    delivery: () => ({ kind: "pinned", comparisonUrl: index.comparisonUrl }),
    fetch: (input) => {
      requests.push(String(input));
      return new Promise<Response>(() => {});
    },
  };
  const view = render(
    <ShellStoreProvider
      comparisonEnvironment={environment}
      context={{ embedded: true }}
      index={index}
      interactive
      route={(catalogue) => routeFromUrl(catalogue, new URL(url))}
      source={source}
    >
      <RemovedPreviewStage
        data={{
          path: request.path,
          kind: "page",
          title: record.entry.title,
          published: { kind: "page" },
        }}
      />
    </ShellStoreProvider>,
  );
  t.after(async () => {
    view.unmount();
    await unregisterDom();
  });
  assert.equal(requests.length, 1);
  await act(async () => {
    source
      .detail(request.path, request.snapshotId)
      .resolve(detailFileFixture(request));
    await flush();
  });
  assert.equal(requests.length, 1);
});
