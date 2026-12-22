import assert from "node:assert/strict";
import { test } from "node:test";

import type { Branch, PullRequest } from "../../api/types";
import type { PublicationRef } from "../../data/publications";
import { branchPath, pullRequestPath } from "../../navigation/paths";
import { rowTarget, sameReference } from "../../viewer/switcher-row";
import type { RefRow } from "../../viewer/switcher-row";

import { attempt, branchRow, pullRow, summary } from "./build-fixtures";

/**
 * Where a switcher row leads, as the row rule of `viewer-build-navigation.md`
 * gives it: every row opens its reference's address, which resolves to what
 * the reference shows now. History opens a failure's details.
 */

const workspace = "acme";
const project = "catalogue";

/** A failed build newer than every publication attempt of its reference. */
const failedBuild = summary({
  state: "failed",
  createdAt: "2026-09-15T16:00:00Z",
});

/** The switcher's row of one branch, as `readRefs` builds it. */
function branchRefRow(branch: Branch): RefRow {
  return {
    ref: { kind: "branch", name: branch.name },
    title: branch.name,
    ready: branch.latestPublicationId,
    newest: branch.newestPublication,
    newestBuild: branch.newestBuild,
  };
}

/** The switcher's row of one pull request, as `readRefs` builds it. */
function pullRefRow(pull: PullRequest): RefRow {
  return {
    ref: { kind: "pull-request", number: pull.number },
    title: "#" + pull.number + " " + pull.title,
    author: pull.author ?? undefined,
    ready: pull.latestPublicationId,
    newest: pull.newestPublication,
    newestBuild: pull.newestBuild,
  };
}

test("every row opens its reference's address, whatever it last did", () => {
  const ready = attempt();
  const failed = attempt({ state: "failed" });
  const branches = [
    // A ready publication still wins over a newer failed build, and a failed
    // attempt opens the reference's stage, not the failure's details.
    branchRow("topic", {
      latestPublicationId: ready.id,
      newestPublication: ready,
      newestBuild: failedBuild,
    }),
    branchRow("topic", { newestBuild: failedBuild }),
    branchRow("topic", { newestPublication: failed }),
    branchRow("topic", { newestBuild: summary({ state: "running" }) }),
    branchRow("topic", { newestBuild: summary({ state: "cancelled" }) }),
    branchRow("topic"),
  ];
  for (const row of branches)
    assert.equal(
      rowTarget(branchRefRow(row), workspace, project),
      branchPath(workspace, project, "topic"),
    );
  for (const pull of [
    pullRow({ newestBuild: summary({ state: "queued" }) }),
    pullRow({ state: "closed", newestBuild: failedBuild }),
    pullRow({ fork: true, newestBuild: failedBuild }),
  ])
    assert.equal(
      rowTarget(pullRefRow(pull), workspace, project),
      pullRequestPath(workspace, project, 14),
    );
});

/**
 * The reader's row, which says Current at its end, as the
 * Publication row composition of `folio-viewer.md` gives it: the reference of
 * the same kind, and the same branch name or pull request number.
 */
test("the reader's row is the reference of the same kind, name or number", () => {
  const main: PublicationRef = { kind: "branch", name: "main" };
  const fourteen: PublicationRef = { kind: "pull-request", number: 14 };
  const cases: [string, PublicationRef, PublicationRef | undefined, boolean][] =
    [
      ["the same branch", main, { kind: "branch", name: "main" }, true],
      ["another branch", main, { kind: "branch", name: "topic" }, false],
      [
        "the same pull request",
        fourteen,
        { kind: "pull-request", number: 14 },
        true,
      ],
      [
        "another pull request",
        fourteen,
        { kind: "pull-request", number: 15 },
        false,
      ],
      [
        "a branch named like the pull request's number",
        { kind: "branch", name: "14" },
        fourteen,
        false,
      ],
      [
        "a pull request beside a branch named like its number",
        fourteen,
        { kind: "branch", name: "14" },
        false,
      ],
      ["an address that names no reference", main, undefined, false],
    ];
  for (const [name, row, current, expected] of cases)
    assert.equal(sameReference(row, current), expected, name);
});
