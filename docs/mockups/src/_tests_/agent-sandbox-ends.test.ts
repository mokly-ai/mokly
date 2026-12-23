/**
 * The Agent tab after Mokly removed a paused sandbox. The branch line
 * offers Open pull request only while GitHub has the branch, so the drawing
 * of a deleted branch offers none, and the other removals keep it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { agentCopy } from "../fixtures/agent-copy";

import { actions, drawnPage } from "./drawn-page";
import { agentPanelSituations } from "./situations/agent-panel";

/** The drawing of each removal of a paused sandbox, by its cause. */
const removals = agentPanelSituations.filter(
  (situation) =>
    "parent" in situation &&
    situation.parent === "app/viewer/branch/agent/lost",
);

test("the drawing of a deleted branch offers no Open pull request, and the other removals keep it", () => {
  const offers = removals.map((situation) => [
    situation.name,
    actions(drawnPage(situation.path)).filter(
      ([, name]) => name === agentCopy.openPullRequest,
    ).length,
  ]);
  assert.deepEqual(offers, [
    ["idle", 1],
    ["branch-merged", 1],
    ["branch-deleted", 0],
  ]);
});
