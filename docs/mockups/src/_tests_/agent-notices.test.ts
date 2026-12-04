/**
 * Who gets which way on from a notice of the agents panel. At a spent
 * overage limit, an owner also gets Open billing, and a member who is not an
 * owner gets Connect Claude alone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { actions, drawnPage } from "./drawn-page";
import { agentLimitSituations } from "./situations/agent-limits";

test("at a spent overage limit, an owner also gets Open billing", () => {
  const limit = agentLimitSituations.find(
    (situation) => situation.name === "limit",
  )?.path;
  const reader = agentLimitSituations.find(
    (situation) => "parent" in situation && situation.parent === limit,
  )?.path;
  assert.ok(limit !== undefined && reader !== undefined);
  const notice = (path: string) =>
    actions(drawnPage(path)).filter(
      ([, name]) => name === "Connect Claude" || name === "Open billing",
    );
  assert.deepEqual(notice(limit), [
    ["primary", "Connect Claude"],
    ["secondary", "Open billing"],
  ]);
  assert.deepEqual(notice(reader), [["primary", "Connect Claude"]]);
});
