import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../../api/errors";
import type { AgentBranch } from "../../api/types";
import { resolveEntry } from "../../viewer/entry";
import type { RoutePullRequests, ViewerAddress } from "../../viewer/entry";

import { agentBranch, agentSession } from "./agent-fixtures";
import { attempt, branchRow, pullRow, summary } from "./build-fixtures";
import {
  noRouteList,
  paged,
  reads,
  routeList,
} from "./entry-resolution-fixture";

function pullAddress(publishingAllowed = true): ViewerAddress {
  return {
    projectId: "project",
    ref: { kind: "pull-request", number: pullRow().number },
    publishingAllowed,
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
    };
    assert.deepEqual(await resolveEntry(address, double, route), {
      kind: "redirect",
      publicationId: "ready",
    });
    assert.deepEqual(
      calls,
      kind === "branch" ? ["listAgentSessions", "listBranches"] : [],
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
    ),
    { kind: "build", buildId: running.id, route: false },
  );
  assert.deepEqual(calls, []);
});

test("the route's completed list stands even when it holds no row for the alias", async () => {
  for (const pulls of [[], [pullRow({ number: 15 })]]) {
    const { double, calls } = reads({ pulls: [pullRow({ fork: true })] });
    assert.deepEqual(
      await resolveEntry(pullAddress(), double, routeList(pulls)),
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
  const entry = await resolveEntry(pullAddress(), double, noRouteList);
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
  );
  assert.equal(entry.kind, "publication");
  assert.deepEqual(calls, ["everyBranch", "getPublication"]);
});

function agentAddress(branch: AgentBranch): ViewerAddress {
  return {
    projectId: branch.projectId,
    ref: { kind: "branch", name: branch.name },
    publishingAllowed: true,
  };
}

test("an agent branch keeps its branch entry and reads the first session's branch ID", async () => {
  const branch = agentBranch({
    sandbox: {
      state: "running",
      step: null,
      link: { id: "link", online: true, serve: "ready" },
    },
  });
  const other = agentBranch({ id: "other" });
  const { double, calls } = reads({
    branches: [branchRow(branch.name, { latestPublicationId: "ready" })],
  });
  double.listAgentSessions = async (projectId, name) => {
    calls.push(`listAgentSessions:${projectId}:${name}`);
    return {
      items: [agentSession(branch, "first"), agentSession(other, "second")],
      nextCursor: "another-page",
    };
  };
  double.getAgentBranch = async (projectId, id) => {
    calls.push(`getAgentBranch:${projectId}:${id}`);
    return branch;
  };
  assert.deepEqual(
    await resolveEntry(agentAddress(branch), double, noRouteList),
    {
      kind: "agent-branch",
      branch,
      stage: { kind: "live" },
    },
  );
  assert.deepEqual(calls, [
    "listAgentSessions:project:agent/topic",
    "listBranches",
    "getAgentBranch:project:agent-branch",
  ]);
});

test("a not-found session list keeps the branch publication redirect", async () => {
  const branch = agentBranch();
  const { double, calls } = reads({
    branches: [branchRow(branch.name, { latestPublicationId: "ready" })],
  });
  double.listAgentSessions = async () => {
    calls.push("listAgentSessions");
    throw new ApiError({
      code: "not-found",
      reason: "not-found",
      message: "Not found.",
      requestId: "request",
      status: 404,
    });
  };
  assert.deepEqual(
    await resolveEntry(agentAddress(branch), double, noRouteList),
    {
      kind: "redirect",
      publicationId: "ready",
    },
  );
  assert.deepEqual(calls, ["listAgentSessions", "listBranches"]);
});

const unavailable = new ApiError({
  code: "unavailable",
  reason: "unavailable",
  message: "Try again shortly.",
  requestId: "agent-discovery",
  status: 503,
});

test("a failed session list uses the ordinary branch read that started alongside it", async () => {
  const { double, calls } = reads({
    branches: [branchRow("main", { latestPublicationId: "ready" })],
  });
  const held = Promise.withResolvers<void>();
  double.listAgentSessions = async () => {
    calls.push("listAgentSessions");
    await held.promise;
    throw unavailable;
  };
  const pending = resolveEntry(
    agentAddress(agentBranch({ name: "main" })),
    double,
    noRouteList,
  );
  const started = [...calls];
  held.resolve();
  assert.deepEqual(await pending, { kind: "redirect", publicationId: "ready" });
  assert.deepEqual(started, ["listAgentSessions", "listBranches"]);
});

test("a failed read of the agent branch named by the session list keeps that error", async () => {
  const branch = agentBranch();
  const { double, calls } = reads({
    branches: [branchRow(branch.name, { latestPublicationId: "ready" })],
  });
  double.listAgentSessions = async () => ({
    items: [agentSession(branch, "session")],
    nextCursor: null,
  });
  double.getAgentBranch = async () => {
    calls.push("getAgentBranch");
    throw unavailable;
  };
  await assert.rejects(
    resolveEntry(agentAddress(branch), double, noRouteList),
    (error) => error === unavailable,
  );
  assert.deepEqual(calls, ["listBranches", "getAgentBranch"]);
});
