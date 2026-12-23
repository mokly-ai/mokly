import assert from "node:assert/strict";
import { test } from "node:test";

import { resolveEntry } from "../../viewer/entry";
import type { RoutePullRequests, ViewerAddress } from "../../viewer/entry";
import { discoveryLeave } from "../data/agent-fixtures";

import { attempt, branchRow, pullRow, summary } from "./build-fixtures";
import {
  noRouteList,
  paged,
  reads,
  readTarget,
  routeList,
} from "./entry-resolution-fixture";

function pullAddress(publishingAllowed = true): ViewerAddress {
  return {
    projectId: "project",
    ref: { kind: "pull-request", number: pullRow().number },
    publishingAllowed,
    viewSandbox: false,
  };
}

for (const kind of ["branch", "pull-request"] as const) {
  test(`a ${kind} alias opens its ready target after newer attempts fail`, async () => {
    const newestPublication = attempt({ state: "failed" });
    const { double, calls } = reads({
      branches: [
        branchRow("topic", { latestPublicationId: "ready", newestPublication }),
      ],
    });
    let routeReads = 0;
    const route: RoutePullRequests = async () => {
      routeReads += 1;
      return paged([
        pullRow({ latestPublicationId: "ready", newestPublication }),
      ]);
    };
    const address: ViewerAddress = {
      projectId: "project",
      ref:
        kind === "branch"
          ? { kind, name: "topic" }
          : { kind, number: pullRow().number },
      publishingAllowed: true,
      viewSandbox: false,
    };
    assert.deepEqual(
      await resolveEntry(address, double, route, discoveryLeave()),
      // The address stays on the reference, so it follows the reference as
      // it moves, and the stage shows the ready target in place.
      { kind: "publication", publication: readTarget },
    );
    assert.deepEqual(
      calls,
      kind === "branch"
        ? ["listAgentSessions", "listBranches", "getPublication"]
        : ["getPublication"],
    );
    assert.equal(routeReads, kind === "branch" ? 0 : 1);
  });
}

test("a pull request alias takes its row from the route's list and lists none again", async () => {
  const running = summary({ state: "running" });
  const { double, calls } = reads();
  assert.deepEqual(
    await resolveEntry(
      pullAddress(),
      double,
      routeList([pullRow({ newestBuild: running })]),
      undefined,
    ),
    { kind: "build", buildId: running.id, route: false },
  );
  assert.deepEqual(calls, []);
});

test("the route's completed list stands even when it holds no row for the alias", async () => {
  for (const pulls of [[], [pullRow({ number: 15 })]]) {
    const { double, calls } = reads({ pulls: [pullRow({ fork: true })] });
    assert.deepEqual(
      await resolveEntry(pullAddress(), double, routeList(pulls), undefined),
      {
        kind: "unpublished",
        reference: pullAddress().ref,
        closed: undefined,
        fork: false,
      },
    );
    assert.deepEqual(calls, []);
  }
});

test("the entry lists pull requests only when the route has not read them", async () => {
  const { double, calls } = reads({ pulls: [pullRow({ fork: true })] });
  const entry = await resolveEntry(
    pullAddress(),
    double,
    noRouteList,
    undefined,
  );
  assert.equal(entry.kind === "unpublished" && entry.fork, true);
  assert.deepEqual(calls, ["listPullRequests"]);
});

test("a closed pull request whose build still runs shows its closed card, for every plan", async () => {
  const running = summary({ state: "queued" });
  for (const publishingAllowed of [true, false]) {
    const { double } = reads();
    assert.deepEqual(
      await resolveEntry(
        pullAddress(publishingAllowed),
        double,
        routeList([pullRow({ state: "closed", newestBuild: running })]),
        undefined,
      ),
      {
        kind: "unpublished",
        reference: { kind: "pull-request", number: 14 },
        closed: "closed",
        fork: false,
      },
    );
  }
});

test("a closed pull request or a fork is named while the plan refuses", async () => {
  const { double } = reads();
  for (const row of [
    pullRow({
      state: "merged",
      newestPublication: attempt({ state: "failed" }),
    }),
    pullRow({ fork: true }),
  ]) {
    const entry = await resolveEntry(
      pullAddress(false),
      double,
      routeList([row]),
      undefined,
    );
    assert.deepEqual(entry, {
      kind: "unpublished",
      reference: pullAddress().ref,
      closed: row.state === "merged" ? "merged" : undefined,
      fork: row.fork,
    });
  }
});

test("a branch alias reads its row for every plan from its own branch list", async () => {
  const running = summary({ state: "running" });
  for (const publishingAllowed of [true, false]) {
    const { double, calls } = reads({
      branches: [branchRow("topic", { newestBuild: running })],
    });
    let asked = false;
    const route: RoutePullRequests = async () => {
      asked = true;
      return undefined;
    };
    assert.deepEqual(
      await resolveEntry(
        {
          projectId: "project",
          ref: { kind: "branch", name: "topic" },
          publishingAllowed,
          viewSandbox: false,
        },
        double,
        route,
        discoveryLeave(),
      ),
      // While the plan refuses publishing, the Team card stands for the build.
      publishingAllowed
        ? { kind: "build", buildId: running.id, route: false }
        : {
            kind: "unpublished",
            reference: { kind: "branch", name: "topic" },
            closed: undefined,
            fork: false,
          },
    );
    assert.deepEqual(calls, ["listAgentSessions", "listBranches"]);
    assert.equal(asked, false);
  }
});

test("a project address shows its default branch's ready target in place", async () => {
  const { double, calls } = reads({
    branches: [
      branchRow("main", { latestPublicationId: "ready" }),
      branchRow("topic", { latestPublicationId: "other" }),
    ],
  });
  assert.deepEqual(
    await resolveEntry(
      { projectId: "project", publishingAllowed: true, viewSandbox: false },
      double,
      noRouteList,
      undefined,
    ),
    {
      kind: "publication",
      publication: readTarget,
      reference: { kind: "branch", name: "main" },
    },
  );
  assert.deepEqual(calls, ["everyBranch", "getPublication"]);
});

test("a project address shows the newest ready branch while its default branch has none", async () => {
  const running = summary({ state: "running" });
  const { double } = reads({
    branches: [
      branchRow("main", { newestBuild: running }),
      branchRow("topic", { latestPublicationId: "ready" }),
    ],
  });
  assert.deepEqual(
    await resolveEntry(
      { projectId: "project", publishingAllowed: true, viewSandbox: false },
      double,
      noRouteList,
      undefined,
    ),
    {
      kind: "publication",
      publication: readTarget,
      reference: { kind: "branch", name: "topic" },
    },
  );
});

test("a project address with nothing ready names the branch whose build it shows", async () => {
  const running = summary({ state: "running" });
  const { double } = reads({
    branches: [branchRow("main", { newestBuild: running })],
  });
  assert.deepEqual(
    await resolveEntry(
      { projectId: "project", publishingAllowed: true, viewSandbox: false },
      double,
      noRouteList,
      undefined,
    ),
    {
      kind: "build",
      buildId: running.id,
      route: false,
      reference: { kind: "branch", name: "main" },
    },
  );
});

test("standalone entry reads the branch list once and offers its default branch", async () => {
  const { double, calls } = reads({
    branches: [
      branchRow("main", {
        newestPublication: attempt({ state: "failed" }),
      }),
    ],
  });
  const entry = await resolveEntry(
    { projectId: "project", publishingAllowed: true, viewSandbox: false },
    double,
    noRouteList,
    undefined,
  );
  assert.equal(entry.kind, "publication");
  assert.deepEqual(calls, ["everyBranch", "getPublication"]);
});
