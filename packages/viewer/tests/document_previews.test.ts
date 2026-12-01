import assert from "node:assert/strict";
import test from "node:test";

import { DeliveryFetchError } from "../src/catalogue/sources.js";
import type { ViewerRead } from "../src/host/types.js";
import { previewEndpoint, requestPreview } from "../src/previews/request.js";
import { removedPreviewData } from "../src/shell/previews.js";

import {
  catalogueFixture,
  indexFixture,
  rawDetailFixtures,
} from "./catalogue_v9_fixture.js";

function metadata(url: string, init?: ResponseInit): Response {
  const response = Response.json(
    {
      schemaVersion: 3,
      path: "guide",
      baseCommit: "b".repeat(40),
      baseRef: "main",
    },
    init,
  );
  Object.defineProperty(response, "url", { value: url });
  return response;
}

test("removed preview metadata rejects an invalid response", async (t) => {
  const data = {
    path: "guide",
    kind: "document" as const,
    title: "Guide",
    colorSchemes: ["light"] as const,
    published: { kind: "document" as const },
  };
  const request = previewEndpoint(
    data,
    { comparisonUrl: "mokly-viewer/diffs/generations/preview/" },
    "https://example.test",
  );
  assert.ok(request);
  const endpoint = request.endpoint.href;
  const elsewhere = "https://elsewhere.test/preview.json";
  const cases = {
    "another origin": () => metadata(elsewhere),
    "an unsuccessful status": () => metadata(endpoint, { status: 404 }),
    "another content type": () =>
      metadata(endpoint, { headers: { "content-type": "text/plain" } }),
  };
  const signal = new AbortController().signal;
  for (const [name, answer] of Object.entries(cases)) {
    await t.test(name, async () => {
      await assert.rejects(
        requestPreview(data, request, { fetch: async () => answer() }, signal),
        DeliveryFetchError,
      );
      await assert.rejects(
        requestPreview(
          data,
          request,
          {
            fetch: async () => metadata(endpoint),
            getTransport:
              () =>
              async ({ url }: ViewerRead) => {
                const response = answer();
                url.href = response.url;
                return response;
              },
          },
          signal,
        ),
        DeliveryFetchError,
      );
      assert.equal(request.endpoint.href, endpoint);
    });
  }
});

test("removed document descriptors and requests retain historical schemes", async () => {
  const index = indexFixture();
  const catalogue = catalogueFixture({
    ...index,
    removedEntries: [
      {
        entry: {
          ...index.documents[0]!,
          path: "guide",
          title: "Guide",
          colorSchemes: ["light", "dark"],
          changes: { included: true, kind: "removed", status: "ready" },
        },
        folderTitles: [],
        preview: { kind: "document" },
      },
    ],
  });
  const data = removedPreviewData(
    catalogue,
    { base: "main" },
    catalogue.removedEntries[0]!.entry,
  );
  assert.ok(data);
  const comparisonUrl = `mokly-viewer/diffs/generations/${"a".repeat(64)}/`;
  const request = previewEndpoint(
    data,
    { comparisonUrl },
    "https://example.test",
  );
  assert.ok(request);
  assert.ok(request.endpoint.pathname.endsWith("/previews/guide/index.json"));
  let deploymentChecks = 0;
  const reads: ViewerRead[] = [];
  const signal = new AbortController().signal;
  const loaded = await requestPreview(
    data,
    request,
    {
      deploymentCheck: async () => {
        deploymentChecks += 1;
        return true;
      },
      fetch: async () => metadata(request.endpoint.href),
      getTransport: () => async (read: ViewerRead) => {
        reads.push(read);
        return metadata(read.url.href);
      },
    },
    signal,
  );
  assert.ok(loaded.content.kind === "document");
  assert.equal(deploymentChecks, 1);
  assert.deepEqual(reads, [
    { url: request.endpoint, kind: "previous-version", signal },
  ]);
  assert.deepEqual(
    loaded.content.views.map((view) => [
      view.colorScheme,
      new URL(view.url).pathname,
    ]),
    [
      [
        "light",
        `/mokly-viewer/diffs/generations/${"a".repeat(64)}/snapshots/before/mokly-generated/guide/index.html`,
      ],
      [
        "dark",
        `/mokly-viewer/diffs/generations/${"a".repeat(64)}/snapshots/before/mokly-generated/guide/index.dark.html`,
      ],
    ],
  );
  assert.equal(
    previewEndpoint(data, { comparisonUrl: null }, "https://example.test"),
    undefined,
  );
});

test("a removed screen's preview uses its held detail without another read", async () => {
  const fixtures = rawDetailFixtures();
  const [snapshotId, detail] = Object.entries(fixtures.removed).find(
    ([, candidate]) => candidate.entry.kind === "screen",
  )!;
  const path = detail.entry.path;
  const root = indexFixture().comparisonUrl!;
  const data = {
    path,
    kind: "screen" as const,
    title: "Retired",
    catalogueIdentity: detail.identity.id,
    snapshotId,
    published: { kind: "screen" as const },
  };
  const request = previewEndpoint(
    data,
    { comparisonUrl: root },
    "https://example.test",
  );
  assert.ok(request);
  assert.equal(
    request.endpoint.href,
    `https://example.test/${root}entries/${path}.json`,
  );
  assert.equal(request.generation.href, `https://example.test/${root}`);
  const environment = {
    fetch: async () => {
      throw new Error("The screen detail is already held");
    },
  };
  const loaded = await requestPreview(
    data,
    request,
    environment,
    new AbortController().signal,
    detail,
  );
  assert.ok(loaded.content.kind === "screen");
  assert.equal(loaded.url, request.endpoint.href);
  assert.deepEqual(
    loaded.content.views.map((view) => new URL(view.url).pathname),
    detail.views.map(
      (view) =>
        `/${root}snapshots/before/mokly-generated/${path}/index.${view.viewport}${view.colorScheme === "dark" ? ".dark" : ""}.html`,
    ),
  );
});
