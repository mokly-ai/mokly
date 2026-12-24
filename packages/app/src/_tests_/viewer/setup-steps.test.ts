import assert from "node:assert/strict";
import { test } from "node:test";

import { setupSteps } from "../../viewer/setup-steps";

/** The states of the three steps for one report of the read. */
function states(step: Parameters<typeof setupSteps>[1]): string[] {
  return setupSteps("acme/storefront", step).map(({ state }) => state);
}

test("the steps are the clone, the install and the live screens, in that order", () => {
  assert.deepEqual(
    setupSteps("acme/storefront", undefined).map(({ label }) => label),
    [
      "Cloning acme/storefront",
      "Installing dependencies",
      "Starting live screens",
    ],
  );
});

test("the clone runs before the first read names a step", () => {
  assert.deepEqual(states(undefined), ["running", "waiting", "waiting"]);
});

test("the steps never go back in the order that the server reports them", () => {
  // The server prepares the live screens before it installs, and names no
  // step once both are done.
  const reported = ["cloning", "starting-screens", "installing", null] as const;
  assert.deepEqual(reported.map(states), [
    ["running", "waiting", "waiting"],
    ["done", "running", "waiting"],
    ["done", "running", "waiting"],
    ["done", "done", "running"],
  ]);
});
