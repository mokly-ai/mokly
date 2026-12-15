import assert from "node:assert/strict";
import { test } from "node:test";

import type {
  SnapshotPresentation,
  SnapshotPresentationLoader,
} from "../src/previews/presentation.js";
import { createComparisonDocuments } from "../src/shell/comparison_documents.js";
import type { LoadedComparison } from "../src/shell/comparison_request.js";

const GENERATION = "https://catalogue.test/mokly-viewer/diffs/generations/one/";
const CURRENT =
  "https://catalogue.test/static/mokly-generated/home/index.desktop.html";

function comparison(generation = GENERATION): LoadedComparison {
  return { url: generation };
}

function fakeLoader(fail?: (address: string) => boolean) {
  const loads: string[] = [];
  const loader: SnapshotPresentationLoader = {
    async load(address, signal, sourceAddress = address) {
      loads.push(address);
      signal.throwIfAborted();
      if (fail?.(address)) throw new Error("The comparison is unavailable.");
      return {
        snapshotAddress: address,
        sourceAddress,
        srcdoc: `<p>${address}</p>`,
      };
    },
  };
  return { loader, loads };
}

function panes(addresses: readonly string[]) {
  return addresses.map((address) => ({ address }));
}

test("ready waits for every selected document and reuses accepted ones", async () => {
  const { loader, loads } = fakeLoader();
  const documents = createComparisonDocuments(() => loader);
  const loaded = comparison();
  const desktop = [`${GENERATION}snapshots/before/d`, CURRENT];
  const both = [...desktop, `${GENERATION}snapshots/before/m`];
  assert.deepEqual(documents.state(loaded, panes(desktop)), {
    status: "loading",
  });
  await documents.present(loaded, panes(desktop), new AbortController().signal);
  const ready = documents.state(loaded, panes(desktop));
  assert.equal(ready.status, "ready");
  assert.deepEqual(
    ready.status === "ready" ? [...ready.presentations.keys()] : [],
    desktop,
  );
  assert.deepEqual(documents.state(loaded, panes(both)), { status: "loading" });
  await documents.present(loaded, panes(both), new AbortController().signal);
  assert.equal(documents.state(loaded, panes(both)).status, "ready");
  assert.deepEqual(loads, both);
});

test("another loaded comparison discards the accepted presentations", async () => {
  const created: LoadedComparison[] = [];
  const { loader, loads } = fakeLoader();
  const documents = createComparisonDocuments((loaded) => {
    created.push(loaded);
    return loader;
  });
  const addresses = [CURRENT];
  const first = comparison();
  const refreshed = comparison();
  await documents.present(
    first,
    panes(addresses),
    new AbortController().signal,
  );
  assert.deepEqual(documents.state(refreshed, panes(addresses)), {
    status: "loading",
  });
  await documents.present(
    refreshed,
    panes(addresses),
    new AbortController().signal,
  );
  assert.equal(documents.state(refreshed, panes(addresses)).status, "ready");
  assert.deepEqual(created, [first, refreshed]);
  assert.deepEqual(loads, [...addresses, ...addresses]);
});

test("a failed document shows the comparison failure and is reported", async () => {
  const reported: unknown[] = [];
  const { loader } = fakeLoader((address) => address === CURRENT);
  const documents = createComparisonDocuments(
    () => loader,
    (error) => reported.push(error),
  );
  const loaded = comparison();
  const addresses = [`${GENERATION}snapshots/before/d`, CURRENT];
  await documents.present(
    loaded,
    panes(addresses),
    new AbortController().signal,
  );
  assert.deepEqual(documents.state(loaded, panes(addresses)), {
    status: "failed",
    message: "The comparison is unavailable.",
  });
  assert.equal(reported.length, 1);
});

test("cancelled work records neither presentations nor failures", async () => {
  const reported: unknown[] = [];
  const pending: ((value: SnapshotPresentation) => void)[] = [];
  const documents = createComparisonDocuments(
    () => ({
      load: (address) =>
        new Promise<SnapshotPresentation>((resolve) =>
          pending.push(resolve),
        ).then(() => ({
          snapshotAddress: address,
          sourceAddress: address,
          srcdoc: "",
        })),
    }),
    (error) => reported.push(error),
  );
  const loaded = comparison();
  const addresses = [CURRENT];
  const controller = new AbortController();
  const work = documents.present(loaded, panes(addresses), controller.signal);
  controller.abort();
  pending[0]?.({
    snapshotAddress: CURRENT,
    sourceAddress: CURRENT,
    srcdoc: "",
  });
  await work;
  assert.deepEqual(documents.state(loaded, panes(addresses)), {
    status: "loading",
  });
  assert.deepEqual(reported, []);
});

test("an unusable generation fails with the loader's copy", async () => {
  const documents = createComparisonDocuments(() => {
    throw new Error("The comparison is unavailable.");
  });
  const loaded = comparison();
  await documents.present(loaded, panes(["x"]), new AbortController().signal);
  assert.deepEqual(documents.state(loaded, panes(["x"])), {
    status: "failed",
    message: "The comparison is unavailable.",
  });
});
