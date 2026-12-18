import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../../api/errors";
import { resolveEntry } from "../../viewer/entry";
import type { RoutePullRequests, ViewerAddress } from "../../viewer/entry";
import { discoveryLeave } from "../data/agent-fixtures";

import { attempt, branchRow, pullRow, summary } from "./build-fixtures";
import {
  noRouteList,
  paged,
  reads,
  routeList,
} from "./entry-resolution-fixture";
import { publication } from "./fixtures";

function pullAddress(publishingAllowed = true): ViewerAddress {
  return {
    projectId: "project",
    ref: { kind: "pull-request", number: pullRow().number },
    publishingAllowed,
  };
}

/** The ready publication that a reference's row names as its newest. */
const target = publication({ id: "ready", projectId: "project" });

for (const kind of ["branch", "pull-request"] as const) {
  test(`a ${kind} alias shows its ready target after newer attempts fail`, async () => {
    const newestPublication = attempt({ state: "failed" });
    const { double, calls } = reads({
      branches: [
        branchRow("topic", { latestPublicationId: "ready", newestPublication }),
      ],
      publications: [target],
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
    };
    assert.deepEqual(
      await resolveEntry(address, double, route, discoveryLeave()),
      { kind: "publication", publication: target },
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

test("the standalone address shows the newest ready publication, and a target it cannot read is missing", async () => {
  const standalone: ViewerAddress = {
    projectId: "project",
    publishingAllowed: true,
  };
  const branches = [branchRow("main", { latestPublicationId: "ready" })];
  const shown = reads({ branches, publications: [target] });
  assert.deepEqual(
    await resolveEntry(standalone, shown.double, noRouteList, undefined),
    { kind: "publication", publication: target },
  );
  assert.deepEqual(shown.calls, ["everyBranch", "getPublication"]);

  const gone = reads({ branches });
  gone.double.getPublication = async () => {
    throw new ApiError({
      code: "not-found",
      reason: "not-found",
      message: "Not found.",
      requestId: "request",
      status: 404,
    });
  };
  assert.deepEqual(
    await resolveEntry(standalone, gone.double, noRouteList, undefined),
    { kind: "missing" },
  );
});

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

test("a closed pull request whose build still runs shows that build, for every plan", async () => {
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
      { kind: "build", buildId: running.id, route: false },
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
        },
        double,
        route,
        discoveryLeave(),
      ),
      { kind: "build", buildId: running.id, route: false },
    );
    assert.deepEqual(calls, ["listAgentSessions", "listBranches"]);
    assert.equal(asked, false);
  }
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
    { projectId: "project", publishingAllowed: true },
    double,
    noRouteList,
    undefined,
  );
  assert.equal(entry.kind, "publication");
  assert.deepEqual(calls, ["everyBranch", "getPublication"]);
});
