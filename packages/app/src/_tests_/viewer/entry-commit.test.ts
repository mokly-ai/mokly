import assert from "node:assert/strict";
import { test } from "node:test";

import { resolveEntry } from "../../viewer/entry";
import type { ViewerAddress } from "../../viewer/entry";

import { attempt, branchRow, summary } from "./build-fixtures";
import { noRouteList, reads } from "./entry-resolution-fixture";
import { publication } from "./fixtures";

const commit = "72d6047e8b1c5a93f0d24e6b7a1c8f35e09d4b21";

function commitAddress(viewSandbox: boolean): ViewerAddress {
  return {
    projectId: "project",
    ref: { kind: "branch", name: "topic" },
    commit,
    publishingAllowed: true,
    viewSandbox,
  };
}

test("a commit address shows that commit's ready publication in place", async () => {
  const ready = publication({ id: "at-commit", headSha: commit });
  const { double, calls } = reads({ commits: { [commit]: ready } });
  for (const viewSandbox of [true, false]) {
    calls.length = 0;
    assert.deepEqual(
      await resolveEntry(
        commitAddress(viewSandbox),
        double,
        noRouteList,
        undefined,
      ),
      { kind: "publication", publication: ready },
    );
    assert.deepEqual(calls, ["readyPublicationAt"]);
  }
});

test("a commit with nothing ready starts a view sandbox pinned to that commit", async () => {
  const { double, calls } = reads({ branches: [branchRow("topic")] });
  assert.deepEqual(
    await resolveEntry(commitAddress(true), double, noRouteList, undefined),
    {
      kind: "view-sandbox",
      reference: { kind: "branch", name: "topic" },
      commit,
      sandbox: { kind: "starting" },
    },
  );
  assert.deepEqual(calls, ["readyPublicationAt", "listBranches"]);
});

test("an alias with no ready publication pins the head each reader observed", async () => {
  const address = { ...commitAddress(true), commit: undefined };
  const heads = [commit, commit, "b".repeat(40), null];
  const visits = [];
  for (const headSha of heads) {
    const { double } = reads({ branches: [branchRow("topic", { headSha })] });
    visits.push(await resolveEntry(address, double, noRouteList, undefined));
  }
  assert.deepEqual(
    visits,
    heads.map((head) => ({
      kind: "view-sandbox",
      reference: { kind: "branch", name: "topic" },
      commit: head,
      sandbox: { kind: "starting" },
    })),
  );
});

test("without view sandboxes, a commit with nothing ready skips the reference's build and failed publication", async () => {
  for (const over of [
    { newestBuild: summary({ state: "running" }) },
    { newestPublication: attempt({ state: "failed" }) },
  ]) {
    const { double, calls } = reads({ branches: [branchRow("topic", over)] });
    assert.deepEqual(
      await resolveEntry(commitAddress(false), double, noRouteList, undefined),
      {
        kind: "unpublished",
        reference: { kind: "branch", name: "topic" },
        closed: undefined,
        fork: false,
      },
    );
    assert.deepEqual(calls, ["readyPublicationAt", "listBranches"]);
  }
});

test("a ready publication's own address leads to its reference at its commit", async () => {
  const { double } = reads();
  for (const [row, ref] of [
    [
      { branch: "topic", pullRequest: null },
      { kind: "branch", name: "topic" },
    ],
    [
      {
        pullRequest: {
          number: 4,
          title: "Topic",
          author: "sam",
          url: "https://github.com/acme/web/pull/4",
        },
      },
      { kind: "pull-request", number: 4 },
    ],
  ] as const) {
    double.getPublication = async (_projectId, id) =>
      publication({ id, headSha: commit, ...row });
    assert.deepEqual(
      await resolveEntry(
        {
          projectId: "project",
          publicationId: "p1",
          publishingAllowed: true,
          viewSandbox: true,
        },
        double,
        noRouteList,
        undefined,
      ),
      { kind: "redirect", ref, commit },
    );
  }
});

test("a failed publication's own address shows it in place", async () => {
  const { double } = reads();
  const entry = await resolveEntry(
    {
      projectId: "project",
      publicationId: "p1",
      publishingAllowed: true,
      viewSandbox: true,
    },
    double,
    noRouteList,
    undefined,
  );
  assert.equal(entry.kind, "publication");
});
