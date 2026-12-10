import assert from "node:assert/strict";
import { test } from "node:test";

import type { StartBranchesQuery } from "../../../data/agent-branches";
import { referencePageLimit } from "../../../data/publications";
import {
  listsName,
  lookUpShown,
  shownStartBranch,
  sinceCommit,
  startBranch,
  startRows,
} from "../../../viewer/panels/start-from";
import type { StartBranch } from "../../../viewer/panels/start-from";
import { build } from "../build-fixtures";
import { publication, pullRequest as pullFixture } from "../fixtures";

const now = Date.parse("2026-12-09T12:00:00Z");

/** A branch whose newest commit is this many minutes old, or has no date. */
function branch(
  name: string,
  minutes: number | null,
  isDefault = false,
): StartBranch {
  return {
    name,
    default: isDefault,
    committedAt:
      minutes === null ? null : new Date(now - minutes * 60_000).toISOString(),
  };
}

/** The route's order: the default branch, then newest commit first. */
const listed = [
  branch("main", 7 * 24 * 60, true),
  branch("calummoore/firna-controls", 40),
  branch("calummoore/sydney-v1", 90),
  branch("alex/onboarding-copy", 2 * 60 + 5),
  branch("alex/bun-migration", 26 * 60),
  branch("alex/no-date", null),
];

/** The rows as name and detail, the way the list shows them. */
function shown(rows: { name: string; detail: string | undefined }[]) {
  return rows.map((row) => [row.name, row.detail ?? ""]);
}

test("the Start from list leads with the shown branch, then the default branch, then the rest newest first with their times", () => {
  assert.deepEqual(
    shown(
      startRows({
        shown: "calummoore/sydney-v1",
        branches: listed,
        query: "",
        now,
      }),
    ),
    [
      ["calummoore/sydney-v1", "This branch"],
      ["main", "Default"],
      ["calummoore/firna-controls", "40m"],
      ["alex/onboarding-copy", "2h"],
      ["alex/bun-migration", "1d"],
      ["alex/no-date", ""],
    ],
  );
});

test("the default branch shown on the bar has one row, which says Default", () => {
  assert.deepEqual(
    shown(startRows({ shown: "main", branches: listed, query: "", now })).slice(
      0,
      2,
    ),
    [
      ["main", "Default"],
      ["calummoore/firna-controls", "40m"],
    ],
  );
});

test("a bar that names no branch of the repository has no This branch row", () => {
  assert.deepEqual(
    shown(startRows({ shown: undefined, branches: listed, query: "", now }))[0],
    ["main", "Default"],
  );
});

test("while the reader searches, the shown branch leads only when its name holds the search", () => {
  const found = [branch("alex/onboarding-copy", 125)];
  assert.deepEqual(
    shown(
      startRows({
        shown: "calummoore/sydney-v1",
        branches: found,
        query: "alex",
        now,
      }),
    ),
    [["alex/onboarding-copy", "2h"]],
  );
  assert.deepEqual(
    shown(
      startRows({
        shown: "calummoore/sydney-v1",
        branches: [],
        query: " SYDNEY ",
        now,
      }),
    ),
    [["calummoore/sydney-v1", "This branch"]],
  );
});

test("the time since a commit counts whole minutes, then whole hours, then whole days", () => {
  const at = (minutes: number) =>
    sinceCommit(new Date(now - minutes * 60_000).toISOString(), now);
  assert.deepEqual(
    [
      at(0),
      at(-5),
      at(59),
      at(60),
      at(23 * 60 + 59),
      at(24 * 60),
      at(50 * 24 * 60),
    ],
    ["1m", "1m", "59m", "1h", "23h", "1d", "50d"],
  );
  assert.equal(sinceCommit(null, now), undefined);
});

test("the dialog starts from the reader's pick, else the shown branch, else the default branch", () => {
  assert.equal(
    startBranch({ picked: "alex/x", shown: "feature", defaultBranch: "main" }),
    "alex/x",
  );
  assert.equal(
    startBranch({ picked: undefined, shown: "feature", defaultBranch: "main" }),
    "feature",
  );
  assert.equal(
    startBranch({ picked: undefined, shown: undefined, defaultBranch: "main" }),
    "main",
  );
});

test("the bar names a branch for a branch, its publication, a pull request that is not from a fork, and a build", () => {
  const pull = (fork: boolean) =>
    pullFixture({ number: 4, branch: "feature/head", fork });
  const fromPull = publication({
    branch: "feature/head",
    pullRequest: { number: 4, title: "T", author: null, url: "https://x" },
  });
  const cases = [
    [{ kind: "branch", name: "main" }, undefined, undefined, "main"],
    [undefined, publication({ branch: "feature/a" }), undefined, "feature/a"],
    [
      { kind: "pull-request", number: 4 },
      undefined,
      pull(false),
      "feature/head",
    ],
    [{ kind: "pull-request", number: 4 }, undefined, pull(true), undefined],
    [undefined, fromPull, undefined, "feature/head"],
    [undefined, undefined, undefined, undefined],
  ] as const;
  for (const [ref, published, pullRequest, expected] of cases)
    assert.equal(
      shownStartBranch({
        ref,
        publication: published,
        pullRequest,
        build: undefined,
      }),
      expected,
      JSON.stringify({ ref, pullRequest }),
    );
  // A build address names its build's branch once the build read answers.
  assert.equal(
    shownStartBranch({
      ref: undefined,
      publication: undefined,
      pullRequest: undefined,
      build: build({ branch: "feature/built" }),
    }),
    "feature/built",
  );
});

/**
 * The route's search, which answers `pages` in order, each with the cursor
 * of the next one, and keeps each query. `endless` gives every page a next
 * page, as a list longer than any walk.
 */
function searchPages(pages: readonly StartBranch[][], endless = false) {
  const queries: StartBranchesQuery[] = [];
  const read = async (query: StartBranchesQuery) => {
    queries.push(query);
    const at = Number(query.cursor ?? "0");
    const last = !endless && at >= pages.length - 1;
    return {
      items: [...(pages[at] ?? [])],
      nextCursor: last ? null : `${at + 1}`,
    };
  };
  return { read, queries };
}

test("the bar's branch stays the shown start branch only where the start branches route lists that exact name", async () => {
  const first = { items: listed, nextCursor: null };
  const more = { items: listed, nextCursor: "next" };
  const searched = (name: string) =>
    listsName(searchPages([[branch("old/topic", 9)]]).read, name);
  const cases = [
    [
      "no branch in the bar",
      lookUpShown(undefined, more, undefined),
      undefined,
    ],
    [
      "listed on the first page",
      lookUpShown("alex/no-date", more, undefined),
      "alex/no-date",
    ],
    [
      "an agent branch that is not on GitHub",
      lookUpShown("jo/lima-1a2b", first, undefined),
      undefined,
    ],
    [
      "a search for the name finds it",
      lookUpShown("old/topic", more, await searched("old/topic")),
      "old/topic",
    ],
    [
      "a search finds only a longer name",
      lookUpShown("old", more, await searched("old")),
      undefined,
    ],
  ] as const;
  for (const [name, actual, expected] of cases)
    assert.deepEqual(actual, { status: "known", shown: expected }, name);
  assert.deepEqual(lookUpShown("old/topic", more, undefined), {
    status: "search",
    name: "old/topic",
  });
});

test("the search for the bar's branch reads 100 names a page and finds the exact name on its second page", async () => {
  const newer = Array.from({ length: 100 }, (_, index) =>
    branch(`release/2-fix-${index}`, index),
  );
  const search = searchPages([newer, [branch("release/2", 9_000)]]);
  assert.equal(await listsName(search.read, "release/2"), true);
  assert.deepEqual(
    search.queries.map((query) => [query.search, query.limit, query.cursor]),
    [
      ["release/2", 100, undefined],
      ["release/2", 100, "1"],
    ],
  );
});

test("a search for the bar's branch with no match up to the page cap counts as not listed", async () => {
  const search = searchPages([[branch("release/2-fix", 1)]], true);
  assert.equal(await listsName(search.read, "release/2"), false);
  assert.equal(search.queries.length, referencePageLimit);
});
