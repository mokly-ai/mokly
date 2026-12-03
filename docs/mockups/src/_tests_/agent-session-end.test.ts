/**
 * Who can act on a session in the agents panel drawings. A live session,
 * one that starts, is ready or works, offers End session in its tab's head
 * to the starter or the owner who reads it, and an ended or lost session
 * offers none. At a spent overage limit, an owner also gets Open billing,
 * and a member who is not an owner gets Connect Claude alone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { byClass, label } from "./design-site-test-helpers";
import { actions, drawnPage } from "./drawn-page";
import { situationStatePaths } from "./product-situations";
import { agentLimitSituations } from "./situations/agent-limits";
import { agentPanelSituations } from "./situations/agent-panel";

/** The head's states of a session that can still end. */
const live = ["Starting", "Ready", "Working"];

test("a live session offers End session, and an ended or lost one does not", () => {
  const states = new Set<string>();
  for (const path of agentPanelSituations.flatMap((situation) =>
    situationStatePaths(situation),
  )) {
    const page = drawnPage(path);
    const status = byClass(page.main, "fo-agent-status").map(label);
    states.add(status.join());
    assert.deepEqual(
      actions(page).filter(([, name]) => name === "End session"),
      status.length === 1 && live.includes(status[0] ?? "")
        ? [["quiet", "End session"]]
        : [],
      path + " " + status.join(),
    );
  }
  // The drawings hold every kind of head: each live state, an ended and a
  // lost session, and the panel with no session.
  assert.deepEqual([...states].sort(), [
    "",
    "Ended",
    "Ready",
    "Starting",
    "Stopped",
    "Working",
  ]);
});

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
