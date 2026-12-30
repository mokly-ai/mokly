import assert from "node:assert/strict";
import { test } from "node:test";

import { viewerHostKeys } from "../../viewer/host-keys";
import type { HostKeyActions } from "../../viewer/host-keys";
import type { PanelId } from "../../viewer/selection";

/*
 * The cloud gives the viewer five keys, which its key sheet lists in the
 * Project group: `c` makes the Comments tab current and `a` the Agent tab.
 * Shift+B, Shift+P and Shift+H open the Branches tab, the Projects panel and
 * the History tab through their panel values. Each only shows a part of the
 * viewer, so each also acts from a canvas frame. A key that the reader's
 * controls do not offer is absent.
 */

/** The keys under the given controls, and each action that a key ran. */
function keysOf(
  offered: Pick<HostKeyActions, "switcher" | "projects"> & {
    comments: boolean;
    agent: boolean;
  },
) {
  const ran: string[] = [];
  const keys = viewerHostKeys({
    showComments: offered.comments ? () => ran.push("comments tab") : undefined,
    showAgent: offered.agent ? () => ran.push("agent tab") : undefined,
    switcher: offered.switcher,
    projects: offered.projects,
    onPanel: (panel: PanelId) => ran.push("panel " + panel),
  });
  const shown = keys.map(({ run: _run, ...key }) => key);
  for (const key of keys) key.run();
  return { shown, ran };
}

test("a reader with both host tabs, a named reference and projects has the five keys, in the sheet's order, and each runs its control's action", () => {
  assert.deepEqual(
    keysOf({ comments: true, agent: true, switcher: true, projects: true }),
    {
      shown: [
        {
          id: "comments",
          key: "c",
          label: "Comments",
          tab: "comments",
          frames: true,
        },
        { id: "agent", key: "a", label: "Agent", tab: "agent", frames: true },
        {
          id: "switcher",
          key: "Shift+b",
          label: "Switch branch",
          frames: true,
        },
        {
          id: "projects",
          key: "Shift+p",
          label: "Switch project",
          frames: true,
        },
        { id: "history", key: "Shift+h", label: "History", frames: true },
      ],
      ran: [
        "comments tab",
        "agent tab",
        "panel switcher",
        "panel projects",
        "panel history",
      ],
    },
  );
});

test("a reader without the Agent tab has no `a` key", () => {
  assert.deepEqual(
    keysOf({ comments: true, agent: false, switcher: true, projects: true }),
    {
      shown: [
        {
          id: "comments",
          key: "c",
          label: "Comments",
          tab: "comments",
          frames: true,
        },
        {
          id: "switcher",
          key: "Shift+b",
          label: "Switch branch",
          frames: true,
        },
        {
          id: "projects",
          key: "Shift+p",
          label: "Switch project",
          frames: true,
        },
        { id: "history", key: "Shift+h", label: "History", frames: true },
      ],
      ran: [
        "comments tab",
        "panel switcher",
        "panel projects",
        "panel history",
      ],
    },
  );
});

test("a reader without the Comments tab has no `c` key, and while the pill names no reference, Shift+B is absent", () => {
  assert.deepEqual(
    keysOf({ comments: false, agent: true, switcher: false, projects: true }),
    {
      shown: [
        { id: "agent", key: "a", label: "Agent", tab: "agent", frames: true },
        {
          id: "projects",
          key: "Shift+p",
          label: "Switch project",
          frames: true,
        },
        { id: "history", key: "Shift+h", label: "History", frames: true },
      ],
      ran: ["agent tab", "panel projects", "panel history"],
    },
  );
});

test("a reader who is not signed in has no projects to switch between, so Shift+P is absent", () => {
  assert.deepEqual(
    keysOf({ comments: false, agent: false, switcher: true, projects: false }),
    {
      shown: [
        {
          id: "switcher",
          key: "Shift+b",
          label: "Switch branch",
          frames: true,
        },
        { id: "history", key: "Shift+h", label: "History", frames: true },
      ],
      ran: ["panel switcher", "panel history"],
    },
  );
});
