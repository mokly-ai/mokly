import assert from "node:assert/strict";
import test from "node:test";

import type { ViewerTransport } from "../packages/viewer/dist/host/types.js";
import {
  MAX_SNAPSHOT_DOCUMENT_BYTES,
  createSnapshotPresentationLoader,
  type SnapshotPresentationEnvironment,
} from "../packages/viewer/dist/previews/presentation.js";
import type { ComparisonDelivery } from "../packages/viewer/dist/shell/comparison_context.js";

const GENERATION =
  "https://catalogue.test/mokly-viewer/diffs/generations/presentation/";
const SNAPSHOT = `${GENERATION}snapshots/before/archive/removed.html`;
const PINNED = { kind: "pinned", comparisonUrl: GENERATION } as const;
const LIVE = { kind: "live" } as const;

interface FetchCall {
  accept: string | null;
  credentials: RequestCredentials | undefined;
  signal: AbortSignal | null;
  url: string;
}

function documentFixture(): Document {
  const src = { localName: "src", namespaceURI: null, value: "figure.svg" };
  const image = { localName: "img", attributes: [src] };
  const root = {
    nodeType: 1,
    get outerHTML() {
      return `<html><head></head><body><img src="${src.value}">Archived</body></html>`;
    },
  };
  return {
    childNodes: [root],
    documentElement: root,
    querySelector: () => null,
    querySelectorAll: () => [image],
  } as unknown as Document;
}

function byteBody(size: number): ReadableStream<Uint8Array> {
  const bytes = new Uint8Array(1024 * 1024).fill(97);
  let remaining = size;
  return new ReadableStream({
    pull(controller) {
      if (remaining === 0) {
        controller.close();
        return;
      }
      const length = Math.min(bytes.byteLength, remaining);
      controller.enqueue(bytes.subarray(0, length));
      remaining -= length;
    },
  });
}

function response(
  url: string,
  options: {
    body?: BodyInit | null;
    contentType?: string;
    status?: number;
  } = {},
): Response {
  const value = new Response(options.body ?? "<p>Archived</p>", {
    headers: {
      "content-type": options.contentType ?? "text/html; charset=utf-8",
    },
    status: options.status ?? 200,
  });
  Object.defineProperty(value, "url", { value: url });
  return value;
}

function environment(value: () => Response, transport?: ViewerTransport) {
  const calls: FetchCall[] = [];
  return {
    calls,
    value: {
      baseUrl: GENERATION,
      ...(transport ? { getTransport: () => transport } : {}),
      fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        calls.push({
          accept: headers.get("accept"),
          credentials: init?.credentials,
          signal: init?.signal ?? null,
          url: String(input),
        });
        return value();
      },
      parse: () => documentFixture(),
    },
  };
}

function removedLoader(
  environment: SnapshotPresentationEnvironment,
  delivery: ComparisonDelivery,
) {
  return createSnapshotPresentationLoader(
    GENERATION,
    "removed-preview",
    delivery,
    environment,
  );
}

test("pinned presentations accept extensionless delivery and cache by address", async () => {
  const fetch = environment(() => response(SNAPSHOT.slice(0, -5)));
  const loader = removedLoader(fetch.value, PINNED);
  const signal = AbortSignal.timeout(15_000);
  const [first, second] = await Promise.all([
    loader.load(SNAPSHOT, signal),
    loader.load(SNAPSHOT, signal),
  ]);
  const third = await loader.load(SNAPSHOT, signal);
  assert.equal(first, second);
  assert.equal(first, third);
  assert.equal(first.snapshotAddress, SNAPSHOT);
  assert.ok(
    first.srcdoc.includes(
      'src="https://catalogue.test/mokly-viewer/diffs/generations/presentation/snapshots/before/archive/figure.svg"',
    ),
  );
  assert.deepEqual(fetch.calls, [
    {
      accept: "text/html",
      credentials: "omit",
      signal,
      url: SNAPSHOT,
    },
  ]);
});

for (const suffix of ["/index.html", "/index", "/", ""]) {
  test(`page snapshots accept the same directory response ${suffix || "without slash"}`, async () => {
    const folder = `${GENERATION}snapshots/before/documents/removed`;
    const requested = `${folder}/index.html`;
    const fetch = environment(() => response(`${folder}${suffix}`));
    const loader = removedLoader(fetch.value, PINNED);
    const result = await loader.load(requested, AbortSignal.timeout(15_000));
    assert.equal(result.snapshotAddress, requested);
    assert.ok(
      result.srcdoc.includes(
        'src="https://catalogue.test/mokly-viewer/diffs/generations/presentation/snapshots/before/documents/removed/figure.svg"',
      ),
    );
  });
}

test("live presentations use same-origin credentials", async () => {
  const fetch = environment(() => response(SNAPSHOT));
  const loader = removedLoader(fetch.value, LIVE);
  await loader.load(SNAPSHOT, AbortSignal.timeout(15_000));
  assert.equal(fetch.calls[0]?.credentials, "same-origin");
});

function rejectsPresentation(
  environment: SnapshotPresentationEnvironment,
  delivery: ComparisonDelivery,
) {
  const loader = removedLoader(environment, delivery);
  return assert.rejects(
    loader.load(SNAPSHOT, new AbortController().signal),
    /previous version is unavailable/i,
  );
}

test("historical fetches reject responses outside the acceptance contract", async (t) => {
  const cases = {
    "another path, even if the transport edits its URL": response(
      SNAPSHOT.replace("removed.html", "other.html"),
    ),
    "another origin": response(
      SNAPSHOT.replace("catalogue.test", "other.test"),
    ),
    "a query": response(`${SNAPSHOT}?changed=1`),
    "another content type": response(SNAPSHOT, {
      contentType: "application/octet-stream",
    }),
    "an unsuccessful status": response(SNAPSHOT, { status: 404 }),
  };
  for (const [name, candidate] of Object.entries(cases)) {
    await t.test(name, async () => {
      const transport: ViewerTransport = async ({ url }) => {
        url.href = candidate.url;
        return candidate;
      };
      const fetch = environment(() => candidate).value;
      await rejectsPresentation(fetch, LIVE);
      await rejectsPresentation(fetch, PINNED);
      const hosted = environment(() => response(SNAPSHOT), transport).value;
      await rejectsPresentation(hosted, PINNED);
    });
  }
});

test("removed-preview failures keep their unavailable copy", async () => {
  const fetch = environment(() => {
    throw new Error("provider details");
  });
  const loader = removedLoader(fetch.value, PINNED);
  await assert.rejects(
    loader.load(
      "https://catalogue.test/static/mokly-generated/archive/index.html",
      new AbortController().signal,
    ),
    /^Error: The previous version is unavailable\.$/,
  );
  assert.deepEqual(fetch.calls, []);
  await assert.rejects(
    loader.load(SNAPSHOT, AbortSignal.timeout(15_000)),
    /^Error: The previous version is unavailable\.$/,
  );
});

test("historical fetches count the body instead of trusting its headers", async () => {
  const oversized = () => {
    const value = response(SNAPSHOT, {
      body: byteBody(MAX_SNAPSHOT_DOCUMENT_BYTES + 1),
    });
    value.headers.set("content-length", "1");
    return value;
  };
  const fetch = environment(oversized).value;
  await rejectsPresentation(fetch, LIVE);
  await rejectsPresentation(fetch, PINNED);
  const hosted = environment(
    () => response(SNAPSHOT),
    async () => oversized(),
  ).value;
  await rejectsPresentation(hosted, PINNED);
});

test("a loader never fetches outside its generation snapshot prefix", async () => {
  const fetch = environment(() => response(SNAPSHOT));
  const loader = removedLoader(fetch.value, LIVE);
  for (const address of [
    `${GENERATION}snapshots/after/archive/removed.html`,
    `${GENERATION}snapshots/`,
    `${GENERATION}snapshots/before/`,
    `${GENERATION}snapshots/beforeX/archive/removed.html`,
    `${GENERATION.replace("presentation", "other")}snapshots/before/archive/removed.html`,
    SNAPSHOT.replace("catalogue.test", "other.test"),
    SNAPSHOT.replace("https://", "https://reader@"),
    `${SNAPSHOT}?changed=1`,
  ])
    await assert.rejects(
      loader.load(address, AbortSignal.timeout(15_000)),
      /previous version is unavailable/i,
    );
  assert.deepEqual(fetch.calls, []);
  assert.throws(
    () =>
      createSnapshotPresentationLoader(
        GENERATION.replace("catalogue.test", "other.test"),
        "removed-preview",
        { kind: "live" },
        fetch.value,
      ),
    /previous version is unavailable/i,
  );
});

test("cancellation stops a historical response body read", async () => {
  let cancelled = false;
  const fetch = environment(() =>
    response(SNAPSHOT, {
      body: new ReadableStream({
        cancel() {
          cancelled = true;
        },
        start() {},
      }),
    }),
  );
  const loader = removedLoader(fetch.value, LIVE);
  const controller = new AbortController();
  const pending = loader.load(SNAPSHOT, controller.signal);
  await new Promise((resolve) => setImmediate(resolve));
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(cancelled, true);
});
