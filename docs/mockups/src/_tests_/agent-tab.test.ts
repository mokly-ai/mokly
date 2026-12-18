/**
 * The agents panel on the cloud's Agent tab of the viewer's right panel, in
 * place of the embedded layout's side panel. Every drawing of the panel
 * shows the right panel on its Agent tab, after Browse, Inspect and Changes, with
 * the cloud's content in the tab's host slot, so that content keeps the
 * cloud's own focus marks, and the side panel stays empty while the
 * comments panel is closed. A phone draws
 * the tab in the panel's open sheet, except in the drawing of the closed
 * sheet, and its dock names the Agent tab. The sheet opens at its expanded
 * height only while a notice or a refusal takes the place of the reader's
 * own composer or stands around it. A ready viewer lists the Agent
 * tab while Browse shows. New branch's + and the Agent tab show only to a
 * reader who has them, and a session's composer only to its starter.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { agentCopy } from "../fixtures/agent-copy";
import { sessions } from "../fixtures/agent-session";
import { members } from "../fixtures/product";

import {
  composers,
  currentTabs,
  drawn,
  newBranchControls,
  only,
  rightPanel,
  stripTabs,
  tabRow,
} from "./agent-tab-page";
import type { Viewport } from "./catalogue-paths";
import { toggleStates } from "./comments-toggle-states";
import {
  attribute,
  byClass,
  childElements,
  elements,
  label,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import { situationStatePaths } from "./product-situations";
import { agentPanelSituations } from "./situations/agent-panel";

/** Every drawing of the agents panel, in the inventory's order. */
const panelPages = agentPanelSituations.flatMap((situation) =>
  situationStatePaths(situation),
);

/** The drawing whose phone view closes the Agent tab's sheet. */
const closedSheet = agentPanelSituations.find(
  (situation) => situation.name === "closed",
)?.path;

/** The ready viewer that the agents panel's drawings open over. */
const readyViewer = "product/viewer/standalone";

const viewports = ["desktop", "mobile"] as const satisfies Viewport[];

test("every drawing of the agents panel shows the right panel on its Agent tab", () => {
  assert.ok(panelPages.length > 0);
  for (const path of panelPages)
    for (const viewport of viewports) {
      const at = path + " " + viewport;
      const page = drawn(path, viewport);
      const panel = rightPanel(page, at);
      const tabs = stripTabs(panel);
      assert.equal(tabs.at(-1)?.label, "Agent", at);
      assert.deepEqual(currentTabs(panel), ["Agent"], at);
      // The tab's body holds one host slot, and the slot holds the cloud's
      // content of the tab.
      const body = only(
        panel,
        (element) => attribute(element, "role") === "tabpanel",
        at,
      );
      assert.equal(attribute(body, "aria-labelledby"), tabs.at(-1)?.id, at);
      const slots = childElements(body);
      assert.deepEqual(
        slots.map((slot) => attribute(slot, "data-mokly-slot")),
        ["hostTab"],
        at,
      );
      assert.equal(byClass(body, "mbk-agent-tab").length, 1, at);
      // The comments panel is closed, as each Comments control in the bar
      // says, so the side panel holds nothing and takes no room from the
      // canvas.
      const states = toggleStates(page);
      assert.ok(states.length > 0, at);
      assert.ok(
        states.every((state) => state === "false"),
        at,
      );
      for (const side of elements(
        page,
        (element) => attribute(element, "data-mokly-slot") === "sidePanel",
      ))
        assert.deepEqual(side.childNodes, [], at);
    }
});

test("a phone draws the Agent tab in the panel's sheet, and its dock names the tab", () => {
  assert.ok(closedSheet);
  assert.ok(panelPages.includes(closedSheet));
  for (const path of panelPages) {
    const page = drawn(path, "mobile");
    assert.equal(
      attribute(rightPanel(page, path), "data-sheet-open") !== undefined,
      path !== closedSheet,
      path,
    );
    const dock = only(
      page,
      (element) => attribute(element, "data-canvas-dock") !== undefined,
      path,
    );
    assert.deepEqual(
      elements(
        dock,
        (element) => attribute(element, "data-dock-control") !== undefined,
      ).map((control) => attribute(control, "data-dock-control")),
      ["catalogue", "host", "fit"],
      path,
    );
    const tab = (element: Element) =>
      attribute(element, "data-dock-control") === "host";
    assert.equal(label(only(dock, tab, path)), "Agent", path);
  }
});

/**
 * Whether a notice or a refusal takes the place of the reader's own
 * composer under the log, or stands around it: the tab's foot holds a
 * notice or a refusal's cause, and no line in the composer's place that
 * names another member as the session's starter.
 */
function stopsReader(panel: Element): boolean {
  const [foot] = byClass(panel, "mbk-agent-tab-foot");
  if (foot === undefined) return false;
  const stop =
    byClass(foot, "mbk-agent-notice").length > 0 ||
    elements(foot, (element) => attribute(element, "role") === "alert").length >
      0;
  const runsLine = byClass(foot, "mbk-agent-aside").some(
    (aside) => attribute(aside, "data-place") === "composer",
  );
  return stop && !runsLine;
}

/** Drawings whose phone sheet keeps its compact height under a line. */
const compactUnderLine = [
  "product/viewer/standalone/agent/reader",
  "product/viewer/standalone/agent/reviewer",
  "product/viewer/standalone/agent/sign-in/reader",
];

test("a phone opens the Agent tab's sheet expanded only while a notice or a refusal takes the place of the reader's composer or stands around it", () => {
  const expanded: string[] = [];
  const compact: string[] = [];
  for (const path of panelPages) {
    const panel = rightPanel(drawn(path, "mobile"), path);
    const stops = stopsReader(panel);
    assert.equal(
      attribute(panel, "data-sheet-expanded") !== undefined,
      stops,
      path,
    );
    (stops ? expanded : compact).push(path);
  }
  assert.ok(expanded.includes("product/viewer/standalone/agent/sign-in"));
  assert.ok(expanded.includes("product/viewer/standalone/agent/paused/limit"));
  for (const path of compactUnderLine) assert.ok(compact.includes(path), path);
});

test("a ready viewer lists the Agent tab after Browse, Inspect and Changes", () => {
  for (const viewport of viewports) {
    const panel = rightPanel(drawn(readyViewer, viewport), viewport);
    assert.deepEqual(
      stripTabs(panel).map((tab) => tab.label),
      ["Browse", "Inspect", "Changes", "Agent"],
      viewport,
    );
    assert.deepEqual(currentTabs(panel), ["Browse"], viewport);
  }
});

/**
 * Who sees what of the agents panel, by drawing: whether the bar draws New
 * branch's +, whether the strip lists the Agent tab, and whether the tab
 * holds a session's composer. Cal can start a branch and runs his session,
 * whose composer stays after each refusal of Open pull request; a reviewer
 * and the readers of a private project on Free read the tab without the +;
 * another member's session has no composer for Cal, also while Mokly cannot
 * use his GitHub token; a reader who hid every tab keeps the composer only
 * where the draft takes the row, as it does for one who can start; and a
 * member with no connected GitHub account has neither the + nor the tab.
 */
const readers = [
  ["product/viewer/standalone", true, true, false],
  ["product/viewer/standalone/agent", true, true, true],
  ["product/viewer/standalone/agent/pull-request/sign-in", true, true, true],
  ["product/viewer/standalone/agent/pull-request/no-commits", true, true, true],
  [
    "product/viewer/standalone/agent/pull-request/start-branch-missing",
    true,
    true,
    true,
  ],
  ["product/viewer/standalone/agent/pull-request/no-access", true, true, true],
  ["product/viewer/standalone/agent/pull-request/failed", true, true, true],
  ["product/viewer/standalone/agent/reader", true, true, false],
  ["product/viewer/standalone/agent/sign-in/reader", true, true, false],
  ["product/viewer/standalone/agent/reviewer", false, true, false],
  ["product/viewer/standalone/agent/reviewer/no-sessions", false, true, false],
  ["product/viewer/standalone/agent/reviewer/hidden", false, true, false],
  ["product/viewer/standalone/agent/draft/hidden", true, true, true],
  ["product/viewer/standalone/agent/plan", false, true, false],
  ["product/viewer/standalone/agent/no-github", false, false, false],
] as const;

test("New branch, the Agent tab and the composer show only to a reader who has them", () => {
  for (const [path, plus, tab, composer] of readers)
    for (const viewport of viewports) {
      const at = path + " " + viewport;
      const page = drawn(path, viewport);
      // A desktop drawing draws the full bar and the compact bar, each with
      // its own +, and a phone the compact bar alone.
      assert.equal(
        newBranchControls(page).length,
        plus ? (viewport === "desktop" ? 2 : 1) : 0,
        at,
      );
      assert.equal(
        stripTabs(rightPanel(page, at)).some((item) => item.label === "Agent"),
        tab,
        at,
      );
      assert.equal(composers(page).length, composer ? 1 : 0, at);
    }
});

/**
 * The tab row of each reader who hid every tab: the reader whom the bar
 * names on desktop, the row's tabs, each with its title and whether it is
 * the current one, and the names of the controls at the row's end. A
 * reviewer's row holds the session history alone. The draft, Untitled, is
 * the only tab of a reader who can start, with + and the session history at
 * the row's end.
 */
const hiddenRows = [
  [
    "product/viewer/standalone/agent/reviewer/hidden",
    members[2].name,
    [],
    [agentCopy.history],
  ],
  [
    "product/viewer/standalone/agent/draft/hidden",
    members[0].name,
    [[agentCopy.untitled, true]],
    [agentCopy.newSession, agentCopy.history],
  ],
] as const;

/** What the open history says of each session: its starter, and Hidden. */
const allHidden = [sessions.dark.starter, sessions.wider.starter].map(
  (starter) => starter + " · " + agentCopy.hidden,
);

// Catches a reviewer's row that draws a draft or a + that a reviewer cannot
// use, a draft that draws the × of a close that would bring it back at once
// (a draft that is the row's only tab draws no ×, as viewer-chrome-agent.md
// says), and a clock that opens the history of another reader, with another
// row, another + or a tab that the reader hid shown.
test("the tab row of a reader who hid every tab holds the draft only for a reader who can start, with no ×, and its clock opens that reader's history", () => {
  for (const [path, reader, tabs, end] of hiddenRows)
    for (const viewport of viewports) {
      const at = path + " " + viewport;
      const row = tabRow(drawn(path, viewport), at);
      assert.deepEqual(row.tabs, tabs, at);
      assert.equal(row.closes, 0, at);
      assert.deepEqual(row.end, end, at);
      if (viewport === "desktop") assert.deepEqual(row.account, [reader], at);
      // The clock leads to the history of the same reader, open over the
      // same row, with both sessions Hidden.
      assert.ok(row.clock !== undefined, at);
      const opened = tabRow(drawn(row.clock, viewport), row.clock);
      assert.deepEqual(opened.account, row.account, at);
      assert.deepEqual(opened.tabs, row.tabs, at);
      assert.equal(opened.closes, 0, at);
      assert.equal(
        opened.end.includes(agentCopy.newSession),
        row.end.includes(agentCopy.newSession),
        at,
      );
      assert.deepEqual(opened.history, allHidden, at);
    }
});
