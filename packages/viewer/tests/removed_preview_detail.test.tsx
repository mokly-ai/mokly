import assert from "node:assert/strict";
import test from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, fireEvent, render } from "@testing-library/react";

import { assertSameElement } from "../../../tests/helpers/dom_assertions.js";
import type { ViewerRead, ViewerTransport } from "../src/host/types.js";
import {
  previewMetadataPath,
  snapshotDocumentPath,
} from "../src/navigation/routes.js";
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
  assertSameElement(view.container.querySelector("iframe"), null);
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

test("a failed page transport can retry and keeps its metadata request when the routed detail arrives", async (t) => {
  const index = indexFixture();
  const record = index.removedEntries.find(
    (item) => item.entry.kind === "page",
  );
  assert.ok(record?.snapshotId);
  const request = { path: record.entry.path, snapshotId: record.snapshotId };
  const origin = "https://catalogue.test";
  const url = `${origin}/view/${request.path}/?snapshot=${request.snapshotId}`;
  const generation = new URL(index.comparisonUrl!, origin);
  const metadata = new URL(previewMetadataPath(request.path), generation);
  const historical = new URL(
    snapshotDocumentPath("before", request.path, "light"),
    generation,
  );
  GlobalRegistrator.register({ url });
  stubDocumentFonts();
  const source = new FakeDataSource();
  const reads: ViewerRead[] = [];
  let resolveMetadata!: (response: Response) => void;
  const heldMetadata = new Promise<Response>((resolve) => {
    resolveMetadata = resolve;
  });
  const transport: ViewerTransport = (read) => {
    reads.push(read);
    if (reads.length === 1) throw new Error("The transport was refused");
    if (read.url.href === metadata.href) return heldMetadata;
    const document = new Response("<!doctype html><p>Previous</p>", {
      headers: { "content-type": "text/html" },
    });
    Object.defineProperty(document, "url", { value: read.url.href });
    return Promise.resolve(document);
  };
  const environment: ComparisonEnvironment = {
    baseUrl: origin,
    delivery: () => ({ kind: "pinned", comparisonUrl: index.comparisonUrl }),
    fetch: () => new Promise<Response>(() => {}),
    getTransport: () => transport,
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
  await act(flush);
  assert.equal(
    view.container.querySelector("h2")?.textContent,
    "Previous version unavailable",
  );
  assert.equal(reads.length, 1);
  fireEvent.click(view.getByRole("button", { name: "Try again" }));
  assert.equal(reads.length, 2);
  await act(async () => {
    source
      .detail(request.path, request.snapshotId)
      .resolve(detailFileFixture(request));
    await flush();
  });
  assert.equal(reads.length, 2);
  assert.equal(reads[1]?.signal.aborted, false);
  await act(async () => {
    const response = Response.json({
      schemaVersion: 3,
      path: request.path,
      baseCommit: "b".repeat(40),
      baseRef: "main",
    });
    Object.defineProperty(response, "url", { value: metadata.href });
    resolveMetadata(response);
    await flush();
  });
  assert.deepEqual(
    reads.map(({ url, kind }) => [url.href, kind]),
    [
      [metadata.href, "previous-version"],
      [metadata.href, "previous-version"],
      [historical.href, "previous-version"],
    ],
  );
  assert.equal(reads[0]?.signal.aborted, true);
  assert.equal(reads[2]?.signal, reads[1]?.signal);
  assert.ok(view.container.querySelector("iframe[data-mokly-preview-frame]"));
});
