import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { test } from "node:test";

import type { CatalogueReadModel } from "@mokly/model";

import type { ViewerScheme, ViewerView } from "../../../viewer/host";
import type { BranchEntry } from "../../../viewer/panels/branch-entries";
import type { PaletteActionInput } from "../../../viewer/panels/palette-actions";
import type { AllInput } from "../../../viewer/panels/palette-all";
import {
  allRows,
  isPaletteTab,
  matchingWords,
  palettePlaceholder,
  panelOpener,
  paletteTabs,
  recentBranches,
} from "../../../viewer/panels/palette-tabs";
import type { Refs } from "../../../viewer/panels/ref-rows";
import { readViewerState } from "../../../viewer/selection";
import { agentBranch } from "../../data/agent-fixtures";
import { repositoryRoot } from "../../root";
import { attempt } from "../build-fixtures";

// The package Button and Expo Router resolve to the doubles before the
// palette's modules load, so they load in Node. The hook belongs to this
// file's own test process.
const doubles = new URL("../../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "@firna/ui/button" || specifier === "expo-router")
      return { url: doubles, shortCircuit: true };
    return next(specifier, context);
  },
});

/** The palette's modules that draw rows, loaded through the doubles. */
async function palette() {
  const actions = await import("../../../viewer/panels/palette-actions");
  const all = await import("../../../viewer/panels/palette-all");
  const screens = await import("../../../viewer/panels/palette-screens");
  return { ...actions, ...all, ...screens };
}

/** The protocol's catalogue index fixture, as the app reads an index. */
const index = JSON.parse(
  readFileSync(
    resolve(repositoryRoot, "docs/protocol/fixtures/catalogue.json"),
    "utf8",
  ),
) as CatalogueReadModel;

/** A branch of the Branches group, whose newest attempt is at `time`. */
function branch(name: string, time?: string): BranchEntry {
  return {
    kind: "branch",
    row: {
      ref: { kind: "branch", name },
      title: name,
      ready: null,
      newest: time ? attempt({ publishedAt: time }) : null,
      newestBuild: null,
    },
  };
}

/** What the actions read, with every control offered unless a case says. */
function actionInput(
  over: Partial<PaletteActionInput> = {},
): PaletteActionInput {
  const nothing = () => undefined;
  return {
    newBranch: nothing,
    share: nothing,
    copyLink: async () => true,
    view: "all" as ViewerView,
    comparable: true,
    onView: nothing,
    projects: nothing,
    settings: nothing,
    scheme: "light" as ViewerScheme,
    onTheme: nothing,
    signOut: nothing,
    ...over,
  };
}

/** The labels of each group's rows. */
function titles(
  groups: readonly { label: string; rows: { title: string }[] }[],
) {
  return groups.map((group) => [
    group.label,
    group.rows.map((row) => row.title),
  ]);
}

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
    { id: "a", title: "Today", detail: "Ready", sha: "7a3c9e5" },
    {
      id: "b",
      title: "Yesterday",
      detail: "Unable to publish",
      sha: "1d84f26",
    },
  ];
  assert.deepEqual(
    ["", "unable", "7A3C", "today", "none"].map((query) =>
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
    ["Account", ["Switch to dark theme", "Docs", "Changelog", "Sign out"]],
  ]);
  const offered = paletteActions(
    actionInput({
      newBranch: undefined,
      share: undefined,
      comparable: false,
      scheme: "dark",
    }),
  );
  assert.deepEqual(titles(offered).slice(0, 1), [
    ["This branch", ["Copy link"]],
  ]);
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

/** What All lists from, with the actions of `actionInput`. */
async function allInput(refs: Refs | undefined): Promise<AllInput> {
  const { paletteActions } = await palette();
  return {
    refs,
    place: {
      workspaceSlug: "acme",
      projectSlug: "catalogue",
      onFollow: () => undefined,
    },
    screens: { status: "ready", index },
    selected: undefined,
    onSelect: () => undefined,
    actions: paletteActions(actionInput()),
  };
}

test("All lists recent branches, changed screens and the first actions, and at most five matches of each with a search", async () => {
  const { allGroups } = await palette();
  const names = ["one", "two", "three", "four", "five", "six"];
  const refs: Refs = {
    branches: names.map((name, at) =>
      branch(name, `2026-09-0${at + 1}T00:00:00Z`),
    ),
    pullRequests: [],
    truncated: false,
  };
  const empty = titles(allGroups(await allInput(refs), ""));
  assert.deepEqual(empty[0], [
    "Recent branches",
    ["six", "five", "four", "three", "two"],
  ]);
  assert.equal(empty[1]?.[0], "Changed screens");
  assert.equal((empty[1]?.[1] as string[]).length, 3);
  assert.deepEqual(empty[2], [
    "Actions",
    ["New branch", "Share", "Copy link", "Show changes only"],
  ]);
  const searched = titles(allGroups(await allInput(refs), "o"));
  assert.deepEqual(searched[0], ["Branches", ["one", "two", "four"]]);
  assert.equal(searched[1]?.[0], "Screens");
  assert.equal(searched[2]?.[0], "Actions");
  assert.ok((searched[2]?.[1] as string[]).length <= 5);
  // Before the references answer, All lists no branch.
  assert.deepEqual(titles(allGroups(await allInput(undefined), ""))[0], [
    "Recent branches",
    [],
  ]);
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
