import assert from "node:assert/strict";
import { test } from "node:test";

import { AccessRetry } from "../../viewer/access-retry";

/*
 * When a refused access check starts again, as `viewer-chrome-live-stage.md`
 * gives it. Each event is one letter: `x` is the refusal of the check that
 * runs, `+` and `-` are reads that find the link online and offline, and `!`
 * is a press on Try again. Each check that starts runs at once.
 */

/** How many checks started after each event, the first check included. */
function checks(events: string): number[] {
  const retry = new AccessRetry();
  let started = 0;
  const start = () => {
    started += 1;
    retry.started("view:a", start);
  };
  start();
  return [...events].map((event) => {
    if (event === "x") retry.refused();
    else if (event === "!") retry.pressed();
    else retry.read("view:a", event === "+");
    return started;
  });
}

test("a refused check starts again once for a read that came before the refusal and once for the link's return", () => {
  const cases: [string, number[]][] = [
    // The return, then nothing until a read finds the link offline.
    ["x+x++", [1, 2, 2, 2, 2]],
    ["x+x-+x-+", [1, 2, 2, 2, 3, 3, 3, 4]],
    // A read before the refusal keeps the check of the return, once.
    ["+x+x+x+", [1, 2, 2, 2, 3, 3, 3]],
    // A read that finds the link offline ends an earlier read.
    ["+-x+", [1, 1, 1, 2]],
    // A read that came before a check started says nothing about its refusal.
    ["+!x", [1, 2, 2]],
    // A press allows both again.
    ["x+x!x+", [1, 2, 2, 3, 3, 4]],
    ["+x+x+!+x", [1, 2, 2, 2, 3, 4, 4, 5]],
  ];
  for (const [events, expected] of cases)
    assert.deepEqual(checks(events), expected, events);
});

test("a read that comes between the call for a check and its start calls for no second one", () => {
  const calls: [string, (retry: AccessRetry) => void][] = [
    [
      "a read before the refusal",
      (retry) => {
        retry.read("view:a", true);
        retry.refused();
      },
    ],
    [
      "a press",
      (retry) => {
        retry.refused();
        retry.pressed();
      },
    ],
  ];
  for (const [name, call] of calls) {
    const retry = new AccessRetry();
    let asked = 0;
    retry.started("view:a", () => {
      asked += 1;
    });
    call(retry);
    retry.read("view:a", true);
    assert.equal(asked, 1, name);
  }
});

test("a read of another sandbox starts no check, and each sandbox on the stage has its own checks", () => {
  const retry = new AccessRetry();
  const asked: string[] = [];
  const start = (sandbox: string) =>
    retry.started(sandbox, () => asked.push(sandbox));
  start("view:a");
  retry.refused();
  retry.read("view:b", true);
  assert.deepEqual(asked, []);
  retry.read("view:a", true);

  start("view:b");
  retry.refused();
  retry.read("view:b", true);
  assert.deepEqual(asked, ["view:a", "view:b"]);

  retry.stopped();
  start("view:b");
  retry.refused();
  retry.read("view:b", true);
  assert.deepEqual(asked, ["view:a", "view:b", "view:b"]);

  start("view:b");
  retry.refused();
  start("view:c");
  retry.read("view:c", true);
  assert.equal(asked.length, 3, "The check of the other sandbox still runs");
});
