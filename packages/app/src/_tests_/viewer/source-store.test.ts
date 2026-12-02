import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import type {
  CatalogueReadModel,
  DetailSource,
  ViewerError,
  ViewerRead,
} from "@mokly/viewer";

import { createCatalogueSources } from "../../viewer/source-store";
import type {
  IndexAnswer,
  SourceReads,
  SourceRequest,
} from "../../viewer/source-store";
import { repositoryRoot } from "../root";

/** The packaged index: the store keeps it and never reads its fields. */
async function packagedIndex(): Promise<CatalogueReadModel> {
  const { readCatalogueIndex } = await import("@mokly/viewer");
  return readCatalogueIndex(
    JSON.parse(
      readFileSync(
        repositoryRoot + "/docs/protocol/fixtures/catalogue-v10.json",
        "utf8",
      ),
    ),
  );
}

const publicA: SourceRequest = {
  origin: "https://p-a.example",
  credentialed: false,
  projectId: "project",
  publicationId: "a",
};
const privateA: SourceRequest = { ...publicA, credentialed: true };
const privateB: SourceRequest = {
  ...privateA,
  origin: "https://p-b.example",
  publicationId: "b",
};

const version: ViewerError = {
  code: "version",
  message: "This catalogue needs a compatible viewer",
  details:
    "Unsupported Mokly detail version 3; this viewer supports version 4.",
};

/** Reads whose index answers the test settles itself, one per request. */
function heldReads() {
  const answers: Array<{
    request: SourceRequest;
    settle: (answer: IndexAnswer | Error) => void;
  }> = [];
  const renewals: SourceRequest[] = [];
  const reads: SourceReads = {
    index: (request) =>
      new Promise((resolve, reject) => {
        answers.push({
          request,
          settle: (answer) =>
            answer instanceof Error ? reject(answer) : resolve(answer),
        });
      }),
    detail:
      (_request, _index, renew): DetailSource =>
      async () => {
        await renew();
        throw new Error("unused detail");
      },
    viewerTransport: (renew) => async () => {
      await renew();
      return new Response();
    },
    renew: async (request) => {
      renewals.push(request);
      await Promise.resolve();
    },
  };
  return { reads, answers, renewals };
}

const settled = () => new Promise((resolve) => setImmediate(resolve));

test("a rebuilt route finds the same source and reads, with a transport for private catalogues only", async () => {
  for (const request of [publicA, privateA]) {
    const { reads, answers } = heldReads();
    const store = createCatalogueSources(reads);
    const source = store.select(request);
    assert.equal(store.state(source).read.status, "idle");
    store.load(source);
    store.load(source);
    assert.equal(answers.length, 1, "a read in flight is joined");
    answers[0]?.settle({ index: await packagedIndex() });
    await settled();
    const ready = store.state(source).read;
    assert.equal(ready.status, "ready");
    assert.equal(store.select({ ...request }), source);
    assert.equal(store.state(source).read, ready);
    assert.equal(
      typeof ready.transport,
      request.credentialed ? "function" : "undefined",
    );
    store.load(source);
    assert.equal(answers.length, 1, "a read index is never read again");
  }
});

test("a failed index read is read again on the next load", async () => {
  const { reads, answers } = heldReads();
  const store = createCatalogueSources(reads);
  const source = store.select(privateA);
  store.load(source);
  answers[0]?.settle(new Error("missing"));
  await settled();
  assert.deepEqual(store.state(source), { read: { status: "failed" } });
  store.load(source);
  assert.equal(answers.length, 2);
  answers[1]?.settle({ index: await packagedIndex() });
  await settled();
  assert.equal(store.state(source).read.status, "ready");
});

test("an index version failure latches and is never read again", async () => {
  const { reads, answers } = heldReads();
  const store = createCatalogueSources(reads);
  const source = store.select(publicA);
  store.load(source);
  answers[0]?.settle({ failure: { details: version.details } });
  await settled();
  assert.deepEqual(store.state(source).failure, { details: version.details });
  store.load(source);
  assert.equal(answers.length, 1);
});

test("only the first package version error latches, with its diagnostics", () => {
  const store = createCatalogueSources(heldReads().reads);
  const source = store.select(publicA);
  for (const code of [
    "catalogue",
    "selection",
    "frame",
    "comparison",
    "markers",
  ] as const) {
    store.report(source, { code, message: "Failed" });
    assert.equal(store.state(source).failure, undefined, code);
  }
  store.report(source, version);
  store.report(source, { ...version, details: "A later diagnostic" });
  store.report(source, { code: "catalogue", message: "Failed" });
  assert.deepEqual(store.state(source).failure, { details: version.details });

  const plain = createCatalogueSources(heldReads().reads);
  const other = plain.select(publicA);
  plain.report(other, { code: "version", message: version.message });
  assert.deepEqual(plain.state(other).failure, {});
});

test("another origin or policy starts empty and ignores the old source", async () => {
  const { reads, answers } = heldReads();
  const store = createCatalogueSources(reads);
  const publicSource = store.select(publicA);
  store.report(publicSource, version);
  const privateSource = store.select(privateA);
  assert.notEqual(privateSource, publicSource);
  assert.equal(store.state(privateSource).failure, undefined);
  store.report(publicSource, version);
  assert.equal(store.state(privateSource).failure, undefined);

  store.load(privateSource);
  const replacement = store.select(privateB);
  let notified = 0;
  store.subscribe(() => (notified += 1));
  answers[0]?.settle({ index: await packagedIndex() });
  await settled();
  assert.equal(notified, 0, "a replaced source's late answer changes nothing");
  assert.equal(store.state(replacement).read.status, "idle");
  assert.equal(store.state(privateSource).read.status, "idle");
  assert.notEqual(store.select(privateA), privateSource);
});

test("a new document starts with no source and no failure", () => {
  const first = createCatalogueSources(heldReads().reads);
  first.report(first.select(publicA), version);
  const reloaded = createCatalogueSources(heldReads().reads);
  assert.deepEqual(reloaded.state(reloaded.select(publicA)), {
    read: { status: "idle" },
  });
});

test("every state change reaches the subscribers", async () => {
  const { reads, answers } = heldReads();
  const store = createCatalogueSources(reads);
  const source = store.select(publicA);
  const seen: string[] = [];
  const stop = store.subscribe(() =>
    seen.push(store.state(source).read.status),
  );
  store.load(source);
  answers[0]?.settle({ index: await packagedIndex() });
  await settled();
  store.report(source, version);
  stop();
  store.select(privateA);
  assert.deepEqual(seen, ["loading", "ready", "ready"]);
});

test("detail and transport renewals that arrive together share one exchange", async () => {
  const { reads, answers, renewals } = heldReads();
  const store = createCatalogueSources(reads);
  const source = store.select(privateA);
  store.load(source);
  answers[0]?.settle({ index: await packagedIndex() });
  await settled();
  const ready = store.state(source).read;
  assert.equal(ready.status, "ready");
  const { detail, transport } = ready;
  assert.ok(transport);
  const read: ViewerRead = {
    url: new URL(privateA.origin),
    kind: "comparison",
    signal: new AbortController().signal,
  };
  const [first, second, third] = await Promise.allSettled([
    detail("a"),
    detail("b"),
    transport(read),
  ]);
  assert.equal(first?.status, "rejected");
  assert.equal(second?.status, "rejected");
  assert.equal(third?.status, "fulfilled");
  assert.deepEqual(renewals, [privateA]);
  await Promise.allSettled([detail("c")]);
  assert.deepEqual(renewals, [privateA, privateA]);
});
