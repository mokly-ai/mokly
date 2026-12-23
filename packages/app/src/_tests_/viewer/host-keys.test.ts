import assert from "node:assert/strict";
import { test } from "node:test";

import { viewerHostKeys } from "../../viewer/host-keys";
import type { HostKeyActions } from "../../viewer/host-keys";
import type { PanelId } from "../../viewer/selection";

/*
 * The cloud gives the viewer three keys, which its key sheet lists in the
 * Project group: `a` makes the Agent tab current. Shift+B and Shift+H open
 * the Branches and History tabs through their panel values. Each only shows a
 * part of the viewer, so each also acts from a canvas frame. A key that the
 * reader's controls do not offer is absent.
 */

/** The keys under the given controls, and each action that a key ran. */
function keysOf(
  offered: Pick<HostKeyActions, "switcher"> & { agent: boolean },
) {
  const ran: string[] = [];
  const keys = viewerHostKeys({
    showAgent: offered.agent ? () => ran.push("agent tab") : undefined,
    switcher: offered.switcher,
    onPanel: (panel: PanelId) => ran.push("panel " + panel),
  });
  const shown = keys.map(({ run: _run, ...key }) => key);
  for (const key of keys) key.run();
  return { shown, ran };
}

test("a reader with the Agent tab and a named reference has the three keys, in the sheet's order, and each runs its control's action", () => {
  assert.deepEqual(keysOf({ agent: true, switcher: true }), {
    shown: [
      { id: "agent", key: "a", label: "Agent", tab: "agent", frames: true },
      { id: "switcher", key: "Shift+b", label: "Switch branch", frames: true },
      { id: "history", key: "Shift+h", label: "History", frames: true },
    ],
    ran: ["agent tab", "panel switcher", "panel history"],
  });
});

test("a reader without the Agent tab has no `a` key", () => {
  assert.deepEqual(keysOf({ agent: false, switcher: true }), {
    shown: [
      { id: "switcher", key: "Shift+b", label: "Switch branch", frames: true },
      { id: "history", key: "Shift+h", label: "History", frames: true },
    ],
    ran: ["panel switcher", "panel history"],
  });
});

test("while the pill names no reference, it offers no switcher, so Shift+B is absent", () => {
  assert.deepEqual(keysOf({ agent: true, switcher: false }), {
    shown: [
      { id: "agent", key: "a", label: "Agent", tab: "agent", frames: true },
      { id: "history", key: "Shift+h", label: "History", frames: true },
    ],
    ran: ["agent tab", "panel history"],
  });
});
