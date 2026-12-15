import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildElapsed,
  elapsedDuration,
  elapsedText,
  liveElapsed,
} from "../../viewer/build-elapsed";

import { build } from "./build-fixtures";

/** The fixture build's `startedAt`, as a clock reading. */
const started = Date.parse("2026-09-15T16:30:05Z");

test("a running build's time is live from its start", () => {
  assert.deepEqual(buildElapsed(build({ state: "running" })), {
    kind: "live",
    since: started,
  });
  assert.equal(liveElapsed(started, started + 102_400), 102_400);
});

test("a server clock ahead of the reader's never makes the time negative", () => {
  assert.equal(liveElapsed(started, started - 5_000), 0);
});

test("a queued build that no worker started has no time", () => {
  assert.deepEqual(buildElapsed(build({ state: "queued", startedAt: null })), {
    kind: "none",
  });
});

test("a queued build after a retry keeps a live time from its start", () => {
  assert.deepEqual(buildElapsed(build({ state: "queued" })), {
    kind: "live",
    since: started,
  });
});

test("an ended build has its final time", () => {
  assert.deepEqual(
    buildElapsed(
      build({ state: "published", finishedAt: "2026-09-15T16:32:19Z" }),
    ),
    { kind: "final", elapsed: 134_000 },
  );
});

test("an ended build with no start, no finish or an unreadable time has none", () => {
  for (const over of [
    { state: "failed", startedAt: null, finishedAt: null },
    { state: "cancelled", finishedAt: null },
    { state: "running", startedAt: "not a time" },
    { state: "published", finishedAt: "not a time" },
  ] as const)
    assert.deepEqual(buildElapsed(build(over)), { kind: "none" }, over.state);
});

test("the time reads m:ss, and h:mm:ss from one hour", () => {
  assert.equal(elapsedText(0), "0:00");
  assert.equal(elapsedText(999), "0:00");
  assert.equal(elapsedText(102_400), "1:42");
  assert.equal(elapsedText(1_800_000), "30:00");
  assert.equal(elapsedText(3_599_999), "59:59");
  assert.equal(elapsedText(3_600_000), "1:00:00");
  assert.equal(elapsedText(3_725_000), "1:02:05");
});

test("the time element carries the whole seconds as a duration", () => {
  assert.equal(elapsedDuration(102_400), "PT102S");
  assert.equal(elapsedDuration(0), "PT0S");
});
