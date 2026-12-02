import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { detailSource, readIndex } from "../../viewer/catalogue-source.web";
import { repositoryRoot } from "../root";

import { host, indexFile, root, withFields } from "./catalogue-source-fixture";
import { removed } from "./fixtures";

const fixtures = repositoryRoot + "/docs/protocol/fixtures/";
const detailFiles: unknown = JSON.parse(
  readFileSync(fixtures + "entry-details.json", "utf8"),
);
const generation =
  "mokly-viewer/diffs/generations/" + "c".repeat(64) + "/entries/";

/** One member of a fixture object, read without asserting its type. */
function member(value: unknown, key: string): unknown {
  assert.ok(typeof value === "object" && value !== null, key);
  const found: unknown = Reflect.get(value, key);
  return found;
}

const current = (path: string) => member(member(detailFiles, "current"), path);
const removedDetail = member(
  member(detailFiles, "removed"),
  removed.snapshotId,
);

/** The packaged index, read the way the host reads every index. */
function packagedIndex() {
  return readIndex(
    root,
    false,
    host({ "/mokly-viewer/index.json": indexFile }).transport,
  );
}

test("a current family and a historical file are read from their own paths", async () => {
  const currentPath = "/mokly-viewer/entries/product/browse/home.json";
  const removedPath = "/" + generation + removed.screen + ".json";
  const { calls, transport } = host({
    [currentPath]: current("product/browse/home"),
    [removedPath]: removedDetail,
  });
  const detail = detailSource({
    root,
    credentialed: false,
    index: await packagedIndex(),
    renew: async () => assert.fail("a public catalogue never renews"),
    transport,
  });
  const read = await detail("product/browse/home");
  assert.equal(read.path, "product/browse/home");
  const previous = await detail(removed.screen, removed.snapshotId);
  assert.deepEqual(
    read.entries.map(({ path }) => path),
    ["product/browse/home", "product/browse/home/empty"],
  );
  assert.equal(
    "snapshotId" in previous && previous.snapshotId,
    removed.snapshotId,
  );
  assert.deepEqual(calls, [
    { path: currentPath, credentials: "omit" },
    { path: removedPath, credentials: "omit" },
  ]);
});

test("a detail of another version keeps the readers' typed version error", async () => {
  const { MoklyVersionError } = await import("@mokly/viewer");
  const path = "/mokly-viewer/entries/guide.json";
  const { transport } = host({
    [path]: withFields(current("guide"), { schemaVersion: 3 }),
  });
  const detail = detailSource({
    root,
    credentialed: false,
    index: await packagedIndex(),
    renew: async () => undefined,
    transport,
  });
  await assert.rejects(detail("guide"), (error) => {
    assert.ok(error instanceof MoklyVersionError);
    assert.equal(error.boundary, "detail");
    assert.equal(error.supported, 5);
    return true;
  });
});

/** A private detail source whose path answers the given statuses first. */
async function privateDetail(
  statuses: number[],
  renewal?: () => Promise<void>,
) {
  const path = "/mokly-viewer/entries/guide.json";
  const reads = host({ [path]: current("guide") }, { [path]: statuses });
  let renewals = 0;
  const detail = detailSource({
    root,
    credentialed: true,
    index: await packagedIndex(),
    renew: async () => {
      renewals += 1;
      await renewal?.();
    },
    transport: reads.transport,
  });
  return { detail, calls: reads.calls, renewals: () => renewals };
}

test("a private detail read that answers 401 renews once and reads once more", async () => {
  const { detail, calls, renewals } = await privateDetail([401]);
  assert.equal((await detail("guide")).path, "guide");
  assert.equal(renewals(), 1);
  assert.deepEqual(
    calls.map((call) => call.credentials),
    ["include", "include"],
  );
});

test("a private detail read that answers 401 after its renewal fails", async () => {
  const { detail, calls, renewals } = await privateDetail([401, 401]);
  await assert.rejects(detail("guide"), { status: 401 });
  assert.equal(renewals(), 1);
  assert.equal(calls.length, 2);
});

test("a refused renewal fails the read without reading again", async () => {
  const { detail, calls } = await privateDetail([401], async () => {
    throw new Error("refused");
  });
  await assert.rejects(detail("guide"), /refused/);
  assert.equal(calls.length, 1);
});

test("only a private read renews, and only after a 401", async () => {
  const path = "/mokly-viewer/entries/guide.json";
  for (const [credentialed, status] of [
    [false, 401],
    [true, 403],
  ] as const) {
    const reads = host({}, { [path]: [status] });
    let renewals = 0;
    const detail = detailSource({
      root,
      credentialed,
      index: await packagedIndex(),
      renew: async () => {
        renewals += 1;
      },
      transport: reads.transport,
    });
    await assert.rejects(detail("guide"), { status });
    assert.equal(renewals, 0, `${credentialed} ${status}`);
  }
});
