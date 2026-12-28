import assert from "node:assert/strict";
import { test } from "node:test";

import {
  allRows,
  isPaletteTab,
  matchingWords,
  palettePlaceholder,
  panelOpener,
  paletteTabs,
  recentBranches,
} from "../../../viewer/panels/palette-tabs";
import { readViewerState } from "../../../viewer/selection";
import { agentBranch } from "../../data/agent-fixtures";

import {
  actionInput,
  branch,
  index,
  palette,
  titles,
} from "./palette-fixtures";

test("the tabs are All, Branches, History, Screens and Actions, and the old panel addresses open Branches and History", () => {
  assert.deepEqual(paletteTabs, [
    "search",
    "switcher",
    "history",
    "screens",
    "actions",
  ]);
  for (const panel of ["switcher", "history", "search", "screens", "actions"])
    assert.equal(
      readViewerState({ panel }, { scheme: "light" }).state.panel,
      panel,
    );
  assert.equal(isPaletteTab("share"), false);
  assert.equal(isPaletteTab("projects"), false);
});

test("focus returns to the pill and History from their tabs, and to no control from All, Screens and Actions", () => {
  assert.deepEqual(
    ["switcher", "history", "search", "screens", "actions", "share"].map(
      (panel) => panelOpener(panel as Parameters<typeof panelOpener>[0]),
    ),
    ["switcher", "history", undefined, undefined, undefined, "share"],
  );
});

test("All's placeholder names every tab on a pointer surface and says Search on a compact one", () => {
  assert.equal(
    palettePlaceholder("search", false),
    "Search branches, history, screens and actions",
  );
  assert.equal(palettePlaceholder("search", true), "Search");
  assert.equal(palettePlaceholder("screens", true), "Search screens");
});

test("the recent branches are the newest first, and a branch with no attempt comes last", () => {
  const entries = [
    branch("main", "2026-09-01T00:00:00Z"),
    branch("idle"),
    branch("topic", "2026-09-10T00:00:00Z"),
    {
      kind: "agent",
      branch: agentBranch({
        name: "jo/new",
        createdAt: "2026-09-05T00:00:00Z",
      }),
    } as const,
  ];
  assert.deepEqual(
    recentBranches(entries).map((entry) =>
      entry.kind === "agent" ? entry.branch.name : entry.row.title,
    ),
    ["topic", "jo/new", "main", "idle"],
  );
  assert.equal(recentBranches(entries, 2).length, 2);
  assert.deepEqual(allRows([1, 2, 3, 4, 5, 6, 7]), [1, 2, 3, 4, 5]);
});

test("History's search matches a row's time, state and short SHA", () => {
  const rows = [
    {
      id: "a",
      title: "Add the pricing table",
      detail: "Cal Moore · 14:20",
      sha: "7a3c9e5",
    },
    {
      id: "b",
      title: "Rename Plans to Pricing",
      detail: "Alex Kim · 11:47",
      sha: "1d84f26",
      flag: { label: "Build failed" },
    },
  ];
  assert.deepEqual(
    ["", "build failed", "7A3C", "14:20", "none"].map((query) =>
      matchingWords(rows, query).map((row) => row.id),
    ),
    [["a", "b"], ["b"], ["a"], ["a"], []],
  );
});

test("the actions show only the controls that the viewer offers", async () => {
  const { matchingActions, paletteActions } = await palette();
  assert.deepEqual(titles(paletteActions(actionInput())), [
    ["This branch", ["New branch", "Share", "Copy link", "Show changes only"]],
    ["Project", ["Switch project", "Settings"]],
    [
      "Account",
      [
        "Switch to dark theme",
        "Docs",
        "Changelog",
        "Send feedback",
        "Sign out",
      ],
    ],
  ]);
  const offered = paletteActions(
    actionInput({
      newBranch: undefined,
      share: undefined,
      copyLink: undefined,
      comparable: false,
      scheme: "dark",
    }),
  );
  const signedOut = paletteActions(
    actionInput({
      newBranch: undefined,
      projects: undefined,
      settings: undefined,
      feedback: undefined,
      signOut: undefined,
      signIn: () => undefined,
    }),
  );
  assert.deepEqual(titles(signedOut).slice(1), [
    ["Project", []],
    ["Account", ["Switch to dark theme", "Docs", "Changelog", "Sign in"]],
  ]);
  // Copy link copies Share's link, so it shows only where Share does.
  assert.deepEqual(titles(offered).slice(0, 1), [["This branch", []]]);
  assert.equal(offered[2]?.rows[0]?.title, "Switch to light theme");
  const changes = paletteActions(
    actionInput({ view: "changes", comparable: false }),
  );
  assert.equal(changes[0]?.rows.at(-1)?.title, "Show all screens");
  assert.deepEqual(
    titles(matchingActions(offered, "sw")).map(([, rows]) => rows),
    [[], ["Switch project"], ["Switch to light theme"]],
  );
});

test("a screen row names its kind and change, its parent, and the selected entry says Current", async () => {
  const { screenRows } = await palette();
  const chosen: string[] = [];
  const rows = screenRows(index, "browse", "product/browse/home", (path) =>
    chosen.push(path),
  );
  assert.deepEqual(
    rows.map((row) => [row.detail, row.mark]),
    [
      ["Screen · Changed", undefined],
      ["Screen · Changed", "Current"],
      ["Screen", undefined],
    ],
  );
  // A variant's title leads with its parent's.
  assert.ok(rows[2]?.title.startsWith((rows[1]?.title ?? "") + " · "));
  rows[0]?.onChoose?.();
  assert.deepEqual(chosen, ["product/browse/details"]);
});

test("the Screens tab groups its rows under each outermost folder, and the entries outside every folder under Screens", async () => {
  const { screenGroups, screenRows } = await palette();
  const rows = screenRows(index, "", undefined, () => undefined);
  assert.deepEqual(
    screenGroups(index, rows).map((group) => [
      group.label,
      group.name,
      group.rows.length,
    ]),
    [
      ["Components", true, 2],
      ["Product overview", true, 4],
      ["Screens", false, 1],
    ],
  );
});
