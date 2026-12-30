import assert from "node:assert/strict";
import { test } from "node:test";

import type { AllInput } from "../../../viewer/panels/palette-all";
import type { PanelRow } from "../../../viewer/panels/panel-rows";
import type { Refs } from "../../../viewer/panels/ref-rows";
import type { ThreadPlace } from "../../../viewer/panels/threads-read";
import type { ProjectThreads } from "../../../viewer/threads/scope";
import { thread } from "../../data/thread-fixtures";

import {
  actionInput,
  branch,
  index,
  noOpening,
  palette,
  titles,
} from "./palette-fixtures";

/** Six commits, newest first, each in October. */
const history: PanelRow[] = [6, 5, 4, 3, 2, 1].map((day) => ({
  id: "commit-" + day,
  title: "Oct " + day,
  detail: "Cal Moore",
  sha: "abc12" + day,
}));

/** What All lists from, with the actions of `actionInput`. */
async function allInput(refs: Refs | undefined): Promise<AllInput> {
  const { paletteActions } = await palette();
  return {
    work: refs && { refs, active: [], archived: [] },
    opening: noOpening,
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

test("for a reader without threads, All lists recent branches, changed screens and the first actions with an empty search", async () => {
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
    ["New thread", "Share", "Copy link", "Show changes only"],
  ]);
  // Before the references answer, All lists no branch.
  assert.deepEqual(titles(allGroups(await allInput(undefined), ""))[0], [
    "Recent branches",
    [],
  ]);
});

test("for a reader without threads, All's search lists at most five matching branches, history entries, screens and actions", async () => {
  const { allGroups } = await palette();
  const searched = titles(allGroups(await allInput(refs), "o"));
  assert.deepEqual(
    searched.map(([label]) => label),
    ["Branches", "Pull requests", "History", "Screens", "Actions"],
  );
  assert.deepEqual(searched[0], ["Branches", ["one", "two", "four"]]);
  // History matches each row's title, author and short SHA, as its tab does.
  assert.deepEqual(searched[2], [
    "History",
    ["Oct 6", "Oct 5", "Oct 4", "Oct 3", "Oct 2"],
  ]);
  assert.ok((searched[4]?.[1] as string[]).length <= 5);
  const bySha = titles(allGroups(await allInput(refs), "abc124"));
  assert.deepEqual(bySha[2], ["History", ["Oct 4"]]);
});

test("for a reader with threads, All lists the five newest threads in the place of the branches", async () => {
  const { allGroups } = await palette();
  const input = await allInput(refs);
  const active = [1, 2, 3, 4, 5, 6].map((at) =>
    thread({ id: "thread-" + at, title: "Thread " + at }),
  );
  const threads: ThreadPlace = {
    threads: {} as ProjectThreads,
    defaultBranch: "main",
    shown: undefined,
    canOpen: true,
  };
  const groups = allGroups(
    {
      ...input,
      work: { refs, active, archived: [] },
      place: { ...input.place, threads },
    },
    "",
  );
  assert.deepEqual(titles(groups)[0], [
    "Threads",
    ["Thread 1", "Thread 2", "Thread 3", "Thread 4", "Thread 5"],
  ]);
});
