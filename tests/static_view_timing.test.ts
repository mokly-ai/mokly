import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";

import { build, fixture, git, write } from "./helpers/static_changes.js";
import { publicationFixture } from "./helpers/static_publication.js";
import { type Timing, timings } from "./helpers/static_timings.js";

/** The totals that the `counts` and `end` records of `output.views` carry. */
const TOTALS = [
  "views",
  "headDocuments",
  "baseDocuments",
  "sharedRenders",
  "headRenders",
  "baseRenders",
  "headReadMs",
  "baseReadMs",
  "comparisonMs",
  "writeMs",
] as const;

/**
 * Every field of a `counts` record of a pass with no base side. Such a pass
 * carries no root totals, so the record holds no other field.
 */
const COUNTS_FIELDS = [
  "schemaVersion",
  "session",
  "pid",
  "role",
  "stage",
  "event",
  "id",
  "parentId",
  "elapsedMs",
  ...TOTALS,
  "leadViews",
  "leadPeakBytes",
];

/**
 * Check the one view pass of a build with no base side, whose head has
 * `documents` documents, and return its start and end records.
 */
function assertHeadOnlyPass(records: Timing[], documents: number) {
  const pass = records.filter((record) => record.stage === "output.views");
  assert.deepEqual(
    pass.map((record) => record.event),
    ["start", "counts", "end"],
  );
  const [start, counts, end] = [pass[0]!, pass[1]!, pass[2]!];
  const write = records.find(
    (record) => record.stage === "output.write" && record.event === "start",
  );
  assert.ok(write);
  for (const record of pass) {
    assert.equal(record.role, "core");
    assert.equal(record.session, write.session);
    assert.equal(record.parentId, write.id);
    assert.equal("path" in record, false);
    assert.equal("props" in record, false);
  }
  assert.equal(start.leadViews, 0);
  assert.equal(start.leadPeakBytes, 0);
  for (const total of TOTALS)
    assert.equal(start[total], undefined, `start record carries ${total}`);
  for (const record of [counts, end]) {
    assert.equal(record.views, documents);
    assert.equal(record.headDocuments, documents);
    assert.equal(record.baseDocuments, 0);
    assert.equal(record.sharedRenders, 0);
    assert.equal(record.headRenders, documents);
    assert.equal(record.baseRenders, 0);
    assert.equal(record.baseReadMs, 0);
    assert.equal(record.comparisonMs, 0);
    assert.equal(record.leadViews, 0);
    assert.equal(record.leadPeakBytes, 0);
    for (const [name, sum] of [
      ["headReadMs", record.headReadMs],
      ["writeMs", record.writeMs],
    ] as const)
      assert.ok(
        typeof sum === "number" && Number.isFinite(sum) && sum >= 0,
        `${record.event} ${name} is a summed duration`,
      );
  }
  assert.deepEqual(Object.keys(counts).sort(), [...COUNTS_FIELDS].sort());
  assert.deepEqual(
    Object.keys(end).sort(),
    [...COUNTS_FIELDS, "durationMs", "status"].sort(),
  );
  assert.equal(end.status, "ok");
  const cache = records.filter(
    (record) =>
      record.stage === "render.cache" && record.phase === "output.views",
  );
  assert.equal(cache.length, 1);
  const counted = cache[0]!;
  assert.equal(counted.event, "counts");
  assert.equal(counted.parentId, start.id);
  assert.ok(records.indexOf(counted) < records.indexOf(end));
  const starts = records.filter(
    (record) => record.role === "core" && record.event === "start",
  );
  const renders = starts.filter((record) => record.stage === "render.document");
  assert.ok(renders.length > 0, "core document renders were recorded");
  for (const render of renders) {
    const ancestors: number[] = [];
    let parentId = render.parentId;
    while (parentId !== undefined) {
      const parent = starts.find(
        (record) => record.session === render.session && record.id === parentId,
      );
      assert.ok(parent, `missing parent of render.document ${render.id}`);
      ancestors.push(parent.id);
      parentId = parent.parentId;
    }
    assert.ok(
      ancestors.includes(start.id),
      `render.document ${render.id} must belong to output.views`,
    );
  }
  assert.equal(
    records.some((record) => record.stage === "review.capture-side"),
    false,
  );
  return { start, end };
}

/** A repository whose base commit has an invalid configuration. */
async function unavailableBase() {
  const root = await publicationFixture();
  await write(root, "historical.json", "{invalid");
  await git(root, "add", "-A");
  await git(root, "commit", "-qm", "invalid historical config");
  await git(root, "branch", "broken-base");
  await write(root, "historical.json", '{"review":{"base":"broken-base"}}');
  await git(root, "add", "-A");
  await git(root, "commit", "-qm", "valid current config");
  return root;
}

test(
  "a build without Changes writes its views in output.views before classification",
  { timeout: 120_000 },
  async (context) => {
    const { root } = await fixture();
    try {
      const result = await build(
        root,
        ["--no-changes", "--debug-timings"],
        "rich",
        context.signal,
      );
      const records = timings(result.stderr);
      const { end } = assertHeadOnlyPass(records, 2);
      const classification = records.findIndex(
        (record) =>
          record.stage === "changes.classify" && record.event === "start",
      );
      assert.ok(classification >= 0, "changes.classify was recorded");
      assert.ok(records.indexOf(end) < classification);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  },
);

test(
  "a build whose base makes Changes unavailable writes its views in output.views",
  { timeout: 120_000 },
  async (context) => {
    const root = await unavailableBase();
    try {
      const result = await build(
        root,
        ["--config=historical.json", "--debug-timings"],
        "rich",
        context.signal,
      );
      assert.equal(result.index.changesStatus, "unavailable");
      assertHeadOnlyPass(timings(result.stderr), 2);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  },
);
