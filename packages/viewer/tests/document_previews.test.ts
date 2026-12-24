import assert from "node:assert/strict";
import test from "node:test";

import { DeliveryFetchError } from "../src/catalogue/sources.js";
import type { ViewerRead } from "../src/host/types.js";
import { previewEndpoint, requestPreview } from "../src/previews/request.js";
import { removedPreviewData } from "../src/shell/previews.js";

import {
  catalogueFixture,
  indexFixture,
  decodedDetailFixtures,
} from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";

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

const removedDocument = {
  path: "guide",
  kind: "document" as const,
  title: "Guide",
  colorSchemes: ["light"] as const,
  published: { kind: "document" as const },
};
const baseUrl = "https://example.test";

test("removed preview metadata refuses a generation outside the catalogue origin", async (t) => {
  const index = indexFixture((value) => {
    value.comparisonUrl = "\\elsewhere.test/x/";
  });
  const request = previewEndpoint(removedDocument, index, baseUrl);
  assert.ok(request);
  const signal = new AbortController().signal;
  for (const dispatch of ["host transport", "Fetch"]) {
    await t.test(dispatch, async () => {
      const requests: string[] = [];
      const fetchMetadata = async (input: RequestInfo | URL) => {
        const url = String(input);
        requests.push(url);
        return metadata(url);
      };
      const environment = {
        baseUrl,
        fetch: fetchMetadata,
        ...(dispatch === "host transport"
          ? {
              getTransport:
                () =>
                ({ url }: ViewerRead) =>
                  fetchMetadata(url),
            }
          : {}),
      };
      await assert.rejects(
        requestPreview(removedDocument, request, environment, signal),
        DeliveryFetchError,
      );
      assert.deepEqual(requests, []);
    });
  }
});

test("removed preview metadata rejects an invalid response", async (t) => {
  const request = previewEndpoint(
    removedDocument,
    { comparisonUrl: "mokly-viewer/diffs/generations/preview/" },
    baseUrl,
  );
  assert.ok(request);
  const endpoint = request.endpoint.href;
  const elsewhere = "https://elsewhere.test/preview.json";
  const cases = {
    "another origin": () => metadata(elsewhere),
    "an unsuccessful status": () => metadata(endpoint, { status: 404 }),
    "another content type": () =>
      metadata(endpoint, { headers: { "content-type": "text/plain" } }),
    "a body cancel that throws": () => {
      const response = metadata(endpoint, { status: 404 });
      response.body!.cancel = () => {
        throw new Error("host cleanup failed");
      };
      return response;
    },
  };
  const signal = new AbortController().signal;
  for (const [name, answer] of Object.entries(cases)) {
    await t.test(name, async () => {
      await assert.rejects(
        requestPreview(
          removedDocument,
          request,
          { baseUrl, fetch: async () => answer() },
          signal,
        ),
        DeliveryFetchError,
      );
      await assert.rejects(
        requestPreview(
          removedDocument,
          request,
          {
            baseUrl,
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

test("rejected removed preview metadata does not wait for its body cancel", async () => {
  const request = previewEndpoint(
    removedDocument,
    { comparisonUrl: "mokly-viewer/diffs/generations/preview/" },
    baseUrl,
  );
  assert.ok(request);
  const endpoint = request.endpoint.href;
  const events: string[] = [];
  let finishCancel!: () => void;
  const cancelled = new Promise<void>((resolve) => {
    finishCancel = resolve;
  });
  const transport = async (): Promise<Response> => {
    const body = new ReadableStream({
      cancel() {
        events.push("cancel started");
        return cancelled;
      },
    });
    const response = new Response(body, { status: 404 });
    Object.defineProperty(response, "url", { value: endpoint });
    return response;
  };
  const read = requestPreview(
    removedDocument,
    request,
    {
      baseUrl,
      fetch: async () => metadata(endpoint),
      getTransport: () => transport,
    },
    new AbortController().signal,
  ).finally(() => events.push("read settled"));
  const rejection = assert.rejects(read, DeliveryFetchError);
  await flush();
  events.push("cancel finished");
  finishCancel();
  await rejection;
  assert.deepEqual(events, [
    "cancel started",
    "read settled",
    "cancel finished",
  ]);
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
  const request = previewEndpoint(data, { comparisonUrl }, baseUrl);
  assert.ok(request);
  assert.ok(request.endpoint.pathname.endsWith("/previews/guide/index.json"));
  let deploymentChecks = 0;
  const reads: ViewerRead[] = [];
  const signal = new AbortController().signal;
  const loaded = await requestPreview(
    data,
    request,
    {
      baseUrl,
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
    previewEndpoint(data, { comparisonUrl: null }, baseUrl),
    undefined,
  );
});

test("a removed screen's preview uses its held detail without another read", async () => {
  const fixtures = decodedDetailFixtures();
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
  const request = previewEndpoint(data, { comparisonUrl: root }, baseUrl);
  assert.ok(request);
  assert.equal(
    request.endpoint.href,
    `https://example.test/${root}entries/${path}.json`,
  );
  assert.equal(request.generation.href, `https://example.test/${root}`);
  const environment = {
    baseUrl,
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
