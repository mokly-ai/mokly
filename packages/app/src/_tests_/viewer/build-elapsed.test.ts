import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildElapsed,
  elapsedDuration,
  elapsedText,
} from "../../viewer/build-elapsed";

import { build } from "./build-fixtures";

/** The fixture build's `startedAt`, as a clock reading. */
const started = Date.parse("2026-09-15T16:30:05Z");

test("a running build's time counts from its start to now", () => {
  assert.equal(
    buildElapsed(build({ state: "running" }), started + 102_400),
    102_400,
  );
});

test("a server clock ahead of the reader's never makes the time negative", () => {
  assert.equal(buildElapsed(build({ state: "running" }), started - 5_000), 0);
});

test("a queued build that no worker started has no time", () => {
  assert.equal(
    buildElapsed(build({ state: "queued", startedAt: null }), started),
    undefined,
  );
});

test("a queued build after a retry keeps counting from its start", () => {
  assert.equal(
    buildElapsed(build({ state: "queued" }), started + 9_000),
    9_000,
  );
});

test("an ended build keeps its final time, whatever the clock says", () => {
  const ended = build({
    state: "published",
    finishedAt: "2026-09-15T16:32:19Z",
  });
  assert.equal(buildElapsed(ended, started + 3_600_000), 134_000);
  assert.equal(buildElapsed(ended, started), 134_000);
});

test("an ended build with no start or no finish has no time", () => {
  assert.equal(
    buildElapsed(
      build({ state: "failed", startedAt: null, finishedAt: null }),
      started,
    ),
    undefined,
  );
  assert.equal(
    buildElapsed(build({ state: "cancelled", finishedAt: null }), started),
    undefined,
  );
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
