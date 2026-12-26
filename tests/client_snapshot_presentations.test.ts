import assert from "node:assert/strict";
import test from "node:test";

import { Window } from "happy-dom";

import {
  createSnapshotPresentationLoader,
  type SnapshotPresentationEnvironment,
} from "../packages/viewer/dist/previews/presentation.js";

const GENERATION =
  "https://catalogue.test/mokly-viewer/diffs/generations/comparison/";
const BEFORE = `${GENERATION}snapshots/before/mokly-generated/home/index.html`;
const AFTER = `${GENERATION}snapshots/after/mokly-generated/home/index.html`;
const CURRENT =
  "https://catalogue.test/static/mokly-generated/home/index.desktop.html";

function documentFixture(): Document {
  const { DOMParser } = new Window();
  return new DOMParser().parseFromString(
    `<html><head><link rel="stylesheet" href="../styles/home.css"></head><body>Snapshot</body></html>`,
    "text/html",
  ) as unknown as Document;
}

function response(
  url: string,
  body: BodyInit = "<p>Snapshot</p>",
  status = 200,
): Response {
  const value = new Response(body, {
    headers: { "content-type": "text/html" },
    status,
  });
  Object.defineProperty(value, "url", { value: url });
  return value;
}

function environment(
  fetch: SnapshotPresentationEnvironment["fetch"],
): SnapshotPresentationEnvironment {
  return {
    baseUrl: GENERATION,
    fetch,
    parse: () => documentFixture(),
  };
}

test("live comparison loaders accept both snapshot sides", async () => {
  const addresses: string[] = [];
  const loader = createSnapshotPresentationLoader(
    GENERATION,
    "comparison",
    { kind: "live" },
    environment(async (input) => {
      const address = String(input);
      addresses.push(address);
      return response(address);
    }),
  );
  const signal = AbortSignal.timeout(15_000);
  assert.equal((await loader.load(BEFORE, signal)).snapshotAddress, BEFORE);
  assert.equal((await loader.load(AFTER, signal)).snapshotAddress, AFTER);
  assert.deepEqual(addresses, [BEFORE, AFTER]);
});

test("pinned panes resolve each document's stylesheet against its requested address", async () => {
  const requests: {
    address: string;
    credentials: RequestCredentials | undefined;
  }[] = [];
  const loader = createSnapshotPresentationLoader(
    GENERATION,
    "comparison",
    { kind: "pinned", comparisonUrl: GENERATION },
    environment(async (input, init) => {
      const address = String(input);
      requests.push({ address, credentials: init?.credentials });
      return response(address === CURRENT ? address.slice(0, -5) : address);
    }),
  );
  const signal = new AbortController().signal;
  const before = await loader.load(BEFORE, signal);
  await assert.doesNotReject(async () => {
    const current = await loader.load(CURRENT, signal);
    assert.equal(current.snapshotAddress, CURRENT);
    assert.match(
      current.srcdoc,
      /href="https:\/\/catalogue\.test\/static\/mokly-generated\/styles\/home\.css"/u,
    );
  });
  assert.equal(before.snapshotAddress, BEFORE);
  assert.match(
    before.srcdoc,
    /href="https:\/\/catalogue\.test\/mokly-viewer\/diffs\/generations\/comparison\/snapshots\/before\/mokly-generated\/styles\/home\.css"/u,
  );
  assert.deepEqual(requests, [
    { address: BEFORE, credentials: "omit" },
    { address: CURRENT, credentials: "omit" },
  ]);
});

test("a snapshot whose images hide members of its document is presented", async () => {
  const parse = () =>
    Object.defineProperties(
      documentFixture(),
      Object.fromEntries(
        [
          "childNodes",
          "documentElement",
          "querySelector",
          "querySelectorAll",
        ].map((name) => [name, { value: { localName: "img" } }]),
      ),
    );
  const fetch = async (input: RequestInfo | URL) => response(String(input));
  const loader = createSnapshotPresentationLoader(
    GENERATION,
    "comparison",
    { kind: "live" },
    { ...environment(fetch), parse },
  );
  const { srcdoc } = await loader.load(BEFORE, new AbortController().signal);
  assert.match(
    srcdoc,
    /^<html><head><link rel="stylesheet" href="https:[^"]+\/styles\/home\.css"><\/head><body>Snapshot<\/body><\/html>$/u,
  );
});

test("pinned comparison confinement rejects after snapshots and other paths", async () => {
  let fetches = 0;
  const loader = createSnapshotPresentationLoader(
    GENERATION,
    "comparison",
    { kind: "pinned", comparisonUrl: GENERATION },
    environment(async (input) => {
      fetches += 1;
      return response(String(input));
    }),
  );
  const signal = new AbortController().signal;
  for (const address of [
    AFTER,
    "https://catalogue.test/static/home/index.desktop.html",
    "https://catalogue.test/static/mokly-generated/",
    "https://catalogue.test/static/mokly-generated-other/home/index.desktop.html",
    "https://other.test/static/mokly-generated/home/index.desktop.html",
  ])
    await assert.rejects(
      loader.load(address, signal),
      { message: "The comparison is unavailable." },
      address,
    );
  assert.equal(fetches, 0);
});

test("comparison confinement rejects every unadvertised subtree", async () => {
  let fetches = 0;
  const loader = createSnapshotPresentationLoader(
    GENERATION,
    "comparison",
    { kind: "live" },
    environment(async () => {
      fetches += 1;
      return response(AFTER);
    }),
  );
  for (const address of [
    `${GENERATION}snapshots/`,
    `${GENERATION}snapshots/before/`,
    `${GENERATION}snapshots/after/`,
    `${GENERATION}snapshots/beforeX/home/index.html`,
    `${GENERATION}snapshots/archive/home/index.html`,
    `${GENERATION.replace("comparison", "other")}snapshots/after/mokly-generated/home/index.html`,
    AFTER.replace("catalogue.test", "other.test"),
    AFTER.replace("https://", "https://reader@"),
    `${AFTER}?revision=2`,
    `${AFTER}#section`,
  ])
    await assert.rejects(
      loader.load(address, AbortSignal.timeout(15_000)),
      /^Error: The comparison is unavailable\.$/,
    );
  assert.equal(fetches, 0);
});

test("an aborted in-flight presentation is not reused", async () => {
  let cancelled = false;
  let fetches = 0;
  const loader = createSnapshotPresentationLoader(
    GENERATION,
    "comparison",
    { kind: "live" },
    environment(async () => {
      fetches += 1;
      if (fetches > 1) return response(AFTER);
      return response(
        AFTER,
        new ReadableStream({
          cancel() {
            cancelled = true;
          },
          start() {},
        }),
      );
    }),
  );
  const firstController = new AbortController();
  const first = loader.load(AFTER, firstController.signal);
  await new Promise((resolve) => setImmediate(resolve));
  firstController.abort();
  const second = loader.load(AFTER, AbortSignal.timeout(15_000));
  await assert.rejects(first, { name: "AbortError" });
  assert.equal((await second).snapshotAddress, AFTER);
  assert.equal(cancelled, true);
  assert.equal(fetches, 2);
});

test("an abort before settlement cannot publish accepted work", async () => {
  let fetches = 0;
  let parses = 0;
  const controller = new AbortController();
  const loader = createSnapshotPresentationLoader(
    GENERATION,
    "comparison",
    { kind: "live" },
    {
      baseUrl: GENERATION,
      fetch: async () => {
        fetches += 1;
        return response(AFTER);
      },
      parse: () => {
        parses += 1;
        if (parses === 1) queueMicrotask(() => controller.abort());
        return documentFixture();
      },
    },
  );
  await assert.rejects(loader.load(AFTER, controller.signal), {
    name: "AbortError",
  });
  assert.equal(
    (await loader.load(AFTER, AbortSignal.timeout(15_000))).snapshotAddress,
    AFTER,
  );
  assert.equal(fetches, 2);
});

test("failed entries are removed and comparison failures keep their copy", async () => {
  let fetches = 0;
  const loader = createSnapshotPresentationLoader(
    GENERATION,
    "comparison",
    { kind: "pinned", comparisonUrl: GENERATION },
    environment(async () => {
      fetches += 1;
      if (fetches === 1) throw new Error("provider details");
      return response(CURRENT);
    }),
  );
  await assert.rejects(
    loader.load(CURRENT, AbortSignal.timeout(15_000)),
    /^Error: The comparison is unavailable\.$/,
  );
  assert.equal(
    (await loader.load(CURRENT, AbortSignal.timeout(15_000))).snapshotAddress,
    CURRENT,
  );
  assert.equal(fetches, 2);
});

test("a rejected snapshot response cancels its unread body", async () => {
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array([60]));
    },
    cancel() {
      cancelled = true;
    },
  });
  const loader = createSnapshotPresentationLoader(
    GENERATION,
    "comparison",
    { kind: "live" },
    environment(async () => response(BEFORE, body, 404)),
  );
  await assert.rejects(loader.load(BEFORE, new AbortController().signal), {
    message: "The comparison is unavailable.",
  });
  assert.equal(cancelled, true);
});
