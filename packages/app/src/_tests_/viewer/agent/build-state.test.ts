import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

import type { BuildStateV1, RebuildState } from "@mokly/model";

import {
  readBuildFailed,
  watchBuildState,
} from "../../../viewer/agent/build-state";
import { agentSchedule } from "../../data/agent-fixtures";

/*
 * Serve's build state on the live stage: the tag row says Build failed in
 * place of Live while the newest finished rebuild failed and no rebuild
 * waits or runs, and every other answer keeps Live. The stage reads the
 * state at once, then every 10 seconds and on each return to the tab, only
 * while the tab shows.
 */

const origin = "https://s-branch.catalogues.example";

/** The failure of the newest finished rebuild, as serve reports it. */
const failedRebuild = {
  number: 4,
  diagnostics: [
    {
      code: "build-invalid",
      text: "[mokly/build-invalid] The entry has no title.",
    },
  ],
};

/** Serve's state, with the newest rebuild in `state` and, if `failed`, the failure. */
function buildState(
  state: RebuildState | undefined,
  failed: boolean,
): BuildStateV1 {
  return {
    schemaVersion: 1,
    revision: 7,
    ...(state === undefined ? {} : { rebuild: { number: 5, state } }),
    ...(failed ? { failedRebuild } : {}),
    pendingViews: [],
    failedViews: [],
  };
}

/** Whether one answer of the session host shows Build failed. */
function tagFor(answer: Response | Error): Promise<boolean> {
  return readBuildFailed(
    async () => {
      if (answer instanceof Error) throw answer;
      return answer;
    },
    origin,
    new AbortController().signal,
  );
}

// Catches a tag that ignores a rebuild that waits or runs, and a tag that
// reads a failed rebuild without serve's report of the failure.
test("the tag row says Build failed only while the newest finished rebuild failed and no rebuild waits or runs", async () => {
  const cases: [RebuildState | undefined, boolean, boolean][] = [
    ["waiting", false, false],
    ["running", false, false],
    ["succeeded", false, false],
    ["failed", false, false],
    ["waiting", true, false],
    ["running", true, false],
    ["succeeded", true, true],
    ["failed", true, true],
    [undefined, false, false],
  ];
  for (const [state, failed, shown] of cases)
    assert.equal(
      await tagFor(Response.json(buildState(state, failed))),
      shown,
      `${state ?? "no rebuild"}, ${failed ? "with" : "without"} a failure`,
    );
});

// Catches a status, a format version or a state that this build cannot read
// taken as serve's report. Each answer would show Build failed if it were.
test("a 404, a failed read, another format and a state that this build cannot read keep Live", async () => {
  const failed = buildState("failed", true);
  const cases: [string, Response | Error][] = [
    ["a serve without the route", Response.json(failed, { status: 404 })],
    ["a refused read", Response.json(failed, { status: 503 })],
    ["a read that never answered", new TypeError("Failed to fetch")],
    ["an answer that is not JSON", new Response("<html>")],
    ["another format", Response.json({ ...failed, schemaVersion: 2 })],
    [
      "a rebuild state that this build does not know",
      Response.json({ ...failed, rebuild: { number: 5, state: "paused" } }),
    ],
    [
      "a failure whose errors this build cannot read",
      Response.json({
        ...failed,
        failedRebuild: { number: 4, diagnostics: ["build-invalid"] },
      }),
    ],
  ];
  for (const [name, answer] of cases)
    assert.equal(await tagFor(answer), false, name);
});

// Catches reads while the tab is hidden, overlapping reads, a missed read on
// the return to the tab, and reads or answers after the stage stops.
test("the stage reads the build state at once, every 10 seconds and on each return to the tab, one read at a time, only while the tab shows, and not after it stops", async () => {
  const tab = agentSchedule();
  const reads: PromiseWithResolvers<boolean>[] = [];
  const signals: AbortSignal[] = [];
  const answers: boolean[] = [];
  const stop = watchBuildState(
    (signal) => {
      const read = Promise.withResolvers<boolean>();
      reads.push(read);
      signals.push(signal);
      return read.promise;
    },
    (failed) => answers.push(failed),
    tab.schedule,
  );
  assert.equal(reads.length, 1, "at once");
  tab.tick(10_000);
  assert.equal(reads.length, 1, "one read at a time");
  reads[0]?.resolve(true);
  await setImmediate();
  tab.tick(10_000);
  assert.equal(reads.length, 2, "every 10 seconds");
  reads[1]?.resolve(false);
  await setImmediate();
  tab.show(false);
  tab.tick(10_000);
  assert.equal(reads.length, 2, "none while the tab is hidden");
  tab.show(true);
  assert.equal(reads.length, 3, "at once on the return to the tab");
  stop();
  assert.equal(signals[2]?.aborted, true, "the stop ends the read");
  reads[2]?.resolve(true);
  await setImmediate();
  tab.tick(10_000);
  tab.show(true);
  assert.equal(reads.length, 3, "none after the stop");
  assert.deepEqual(answers, [true, false]);
});
