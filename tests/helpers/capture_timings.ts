import assert from "node:assert/strict";

import type { timings } from "./static_timings.js";

type Timing = ReturnType<typeof timings>[number];

export function assertCapture(
  records: Timing[],
  side: "base" | "head",
  parentStage: string,
  views: number,
) {
  const captured = records.filter(
    (record) => record.stage === "review.capture-side",
  );
  assert.deepEqual(
    captured.map((record) => record.event),
    ["start", "counts", "end"],
  );
  const [start, counts, end] = [captured[0]!, captured[1]!, captured[2]!];
  assert.equal(counts.views, views);
  assert.equal(counts.uncapturedViews, 0);
  assert.ok(counts.encodedBytes! > 0);
  assert.ok(counts.retainedBytes! >= counts.encodedBytes!);
  assert.ok(counts.retainedBytes! <= 256 * 1024 * 1024);
  assert.equal(end.status, "ok");
  assert.equal(start.views, undefined);
  assert.equal(start.uncapturedViews, undefined);
  assert.equal(end.uncapturedViews, undefined);
  assert.equal(start.retainedBytes, undefined);
  assert.equal(start.encodedBytes, undefined);
  const parent = records.find(
    (record) => record.event === "start" && record.id === start.parentId,
  );
  assert.ok(parent);
  assert.equal(parent.stage, parentStage);
  for (const record of captured) {
    assert.equal(record.side, side);
    assert.equal(record.role, "core");
    assert.equal(record.session, parent.session);
    assert.equal(record.parentId, parent.id);
    assert.equal("path" in record, false);
    assert.equal("props" in record, false);
  }
  const validation = records.find(
    (record) =>
      record.stage === "review.capture-validate" &&
      record.event === "start" &&
      record.parentId === start.id,
  );
  assert.ok(validation);
  for (const [stage, count] of [
    ["review.capture-validate", 1],
    ["review.capture-document", views],
    ["review.capture-encode", views],
    ["review.capture-closure", views],
  ] as const) {
    const ended = records.filter(
      (record) =>
        record.stage === stage &&
        record.event === "end" &&
        (stage === "review.capture-validate"
          ? record.id === validation.id
          : record.parentId === validation.id),
    );
    assert.equal(ended.length, count, `${side} ${stage}`);
    for (const record of ended) {
      assert.equal(record.status, "ok");
      assert.equal(record.session, counts.session);
      assert.equal("path" in record, false);
      assert.equal("props" in record, false);
    }
  }
  return { start, parent };
}
