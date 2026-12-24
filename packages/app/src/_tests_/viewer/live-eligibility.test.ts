import assert from "node:assert/strict";
import { test } from "node:test";

import { canStartLive } from "../../viewer/live-eligibility";

import { branchRow, pullRow } from "./build-fixtures";

/*
 * Who can have a view sandbox of a reference, as `viewer-chrome-live-stage.md`
 * gives it: the deployment runs them, the repository is connected, the plan
 * publishes, and a pull request is open and from the project's repository.
 */

const project = { repositoryConnected: true, publishingAllowed: true };
const branch = { kind: "branch", name: "topic" } as const;
const pull = { kind: "pull-request", number: 14 } as const;
const allowed = {
  viewSandbox: true,
  project,
  reference: branch,
  row: branchRow("topic"),
};

test("a branch of a connected project that publishes can start live screens", () => {
  assert.equal(canStartLive(allowed), true);
  assert.equal(canStartLive({ ...allowed, row: undefined }), true);
});

test("no live start without the deployment's view sandboxes, a connected repository, a plan that publishes, or a reference", () => {
  for (const viewSandbox of [false, undefined])
    assert.equal(canStartLive({ ...allowed, viewSandbox }), false);
  assert.equal(
    canStartLive({
      ...allowed,
      project: { ...project, repositoryConnected: false },
    }),
    false,
  );
  assert.equal(
    canStartLive({
      ...allowed,
      project: { ...project, publishingAllowed: false },
    }),
    false,
  );
  assert.equal(canStartLive({ ...allowed, reference: undefined }), false);
});

test("a pull request starts only when its read row is open and not from a fork", () => {
  const at = (row: ReturnType<typeof pullRow> | undefined) =>
    canStartLive({ ...allowed, reference: pull, row });
  assert.equal(at(pullRow()), true);
  assert.equal(at(undefined), false, "unread");
  assert.equal(at(pullRow({ number: 15 })), false, "another pull request");
  assert.equal(at(pullRow({ state: "closed" })), false, "closed");
  assert.equal(at(pullRow({ state: "merged" })), false, "merged");
  assert.equal(at(pullRow({ fork: true })), false, "fork");
});
