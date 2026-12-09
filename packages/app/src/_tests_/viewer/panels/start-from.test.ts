import assert from "node:assert/strict";
import { test } from "node:test";

import {
  shownStartBranch,
  sinceCommit,
  startBranch,
  startRows,
} from "../../../viewer/panels/start-from";
import type { StartBranch } from "../../../viewer/panels/start-from";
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

test("the bar names a branch for a branch, its publication, and a pull request that is not from a fork", () => {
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
    [undefined, fromPull, undefined, undefined],
    [undefined, undefined, undefined, undefined],
  ] as const;
  for (const [ref, published, pullRequest, expected] of cases)
    assert.equal(
      shownStartBranch({ ref, publication: published, pullRequest }),
      expected,
      JSON.stringify({ ref, pullRequest }),
    );
});
