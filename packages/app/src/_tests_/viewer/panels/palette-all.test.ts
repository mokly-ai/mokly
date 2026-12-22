import assert from "node:assert/strict";
import { test } from "node:test";

import type { AllInput } from "../../../viewer/panels/palette-all";
import type { PanelRow } from "../../../viewer/panels/panel-rows";
import type { Refs } from "../../../viewer/panels/ref-rows";

import {
  actionInput,
  branch,
  index,
  palette,
  titles,
} from "./palette-fixtures";

/** Six history rows, newest first, each in October. */
const history: PanelRow[] = [6, 5, 4, 3, 2, 1].map((day) => ({
  id: "publication-" + day,
  title: "Oct " + day,
  detail: "Ready",
  sha: "abc12" + day,
}));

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
    history,
    screens: { status: "ready", index },
    selected: undefined,
    onSelect: () => undefined,
    actions: paletteActions(actionInput()),
  };
}

/** Six branches, the newest last. */
const refs: Refs = {
  branches: ["one", "two", "three", "four", "five", "six"].map((name, at) =>
    branch(name, `2026-09-0${at + 1}T00:00:00Z`),
  ),
  pullRequests: [],
  truncated: false,
};

test("All lists recent branches, changed screens and the first actions with an empty search", async () => {
  const { allGroups } = await palette();
  const empty = titles(allGroups(await allInput(refs), ""));
  assert.deepEqual(
    empty.map(([label]) => label),
    ["Recent branches", "Changed screens", "Actions"],
  );
  assert.deepEqual(empty[0], [
    "Recent branches",
    ["six", "five", "four", "three", "two"],
  ]);
  assert.equal((empty[1]?.[1] as string[]).length, 3);
  assert.deepEqual(empty[2], [
    "Actions",
    ["New branch", "Share", "Copy link", "Show changes only"],
  ]);
  // Before the references answer, All lists no branch.
  assert.deepEqual(titles(allGroups(await allInput(undefined), ""))[0], [
    "Recent branches",
    [],
  ]);
});

test("All's search lists at most five matching branches, history entries, screens and actions", async () => {
  const { allGroups } = await palette();
  const searched = titles(allGroups(await allInput(refs), "o"));
  assert.deepEqual(
    searched.map(([label]) => label),
    ["Branches", "History", "Screens", "Actions"],
  );
  assert.deepEqual(searched[0], ["Branches", ["one", "two", "four"]]);
  // History matches each row's time, state and short SHA, as its tab does.
  assert.deepEqual(searched[1], [
    "History",
    ["Oct 6", "Oct 5", "Oct 4", "Oct 3", "Oct 2"],
  ]);
  assert.ok((searched[3]?.[1] as string[]).length <= 5);
  const bySha = titles(allGroups(await allInput(refs), "abc124"));
  assert.deepEqual(bySha[1], ["History", ["Oct 4"]]);
});
