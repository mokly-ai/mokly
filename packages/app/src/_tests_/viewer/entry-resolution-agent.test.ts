import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

import { ApiError } from "../../api/errors";
import type { AgentBranch } from "../../api/types";
import { resolveEntry } from "../../viewer/entry";
import type { ViewerAddress } from "../../viewer/entry";
import { discoveryLeave } from "../data/agent-fixtures";

import { agentBranch, agentSession } from "./agent-fixtures";
import { branchRow } from "./build-fixtures";
import { noRouteList, reads, readTarget } from "./entry-resolution-fixture";
import { publication } from "./fixtures";

/*
 * A branch address that can name an agent branch, as `viewer-address-state.md`
 * gives it: where the deployment runs branch sandboxes, the session list finds
 * the agent branch, which keeps its address; elsewhere the address reads only
 * the ordinary branch row.
 */
function agentAddress(branch: AgentBranch): ViewerAddress {
  return {
    projectId: branch.projectId,
    ref: { kind: "branch", name: branch.name },
    publishingAllowed: true,
    viewSandbox: false,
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
    await resolveEntry(
      agentAddress(branch),
      double,
      noRouteList,
      discoveryLeave(),
    ),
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

test("a project address shows an agent branch's own stage when that branch is the one it shows", async () => {
  const branch = agentBranch();
  const { double } = reads({
    branches: [
      branchRow("main"),
      branchRow(branch.name, { latestPublicationId: "ready" }),
    ],
  });
  double.listAgentSessions = async () => ({
    items: [agentSession(branch, "first")],
    nextCursor: null,
  });
  double.getAgentBranch = async () => branch;
  double.listPublications = async () => ({
    items: [publication({ id: readTarget.id, branch: branch.name })],
    nextCursor: null,
  });
  const entry = await resolveEntry(
    { ...agentAddress(branch), ref: undefined },
    double,
    noRouteList,
    discoveryLeave(),
  );
  assert.equal(entry.kind === "agent-branch" && entry.branch, branch);
});

test("an agent branch without a ready target shows the start branch target, not a historical upload", async () => {
  const branch = agentBranch({
    sandbox: { state: "paused", step: null, link: null },
  });
  const { double } = reads({
    branches: [
      branchRow(branch.name),
      branchRow(branch.startBranch, { latestPublicationId: readTarget.id }),
    ],
  });
  double.listAgentSessions = async () => ({
    items: [agentSession(branch, "first")],
    nextCursor: null,
  });
  double.getAgentBranch = async () => branch;
  double.listPublications = async () => ({
    items: [publication({ id: "historical", branch: branch.startBranch })],
    nextCursor: null,
  });
  const entry = await resolveEntry(
    agentAddress(branch),
    double,
    noRouteList,
    discoveryLeave(),
  );
  assert.deepEqual(entry, {
    kind: "agent-branch",
    branch,
    stage: { kind: "publication", publication: readTarget },
  });
});

test("a not-found session list keeps the branch and its publication", async () => {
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
    await resolveEntry(
      agentAddress(branch),
      double,
      noRouteList,
      discoveryLeave(),
    ),
    { kind: "publication", publication: readTarget },
  );
  assert.deepEqual(calls, [
    "listAgentSessions",
    "listBranches",
    "getPublication",
  ]);
});

const unavailable = new ApiError({
  code: "unavailable",
  reason: "unavailable",
  message: "Try again shortly.",
  requestId: "agent-discovery",
  status: 503,
});

test("where agents run, a ready branch waits for the session list, and a failed list uses the ordinary branch read that started alongside it", async () => {
  const { double, calls } = reads({
    branches: [branchRow("main", { latestPublicationId: "ready" })],
  });
  const held = Promise.withResolvers<void>();
  double.listAgentSessions = async () => {
    calls.push("listAgentSessions");
    await held.promise;
    throw unavailable;
  };
  const order: string[] = [];
  const pending = resolveEntry(
    agentAddress(agentBranch({ name: "main" })),
    double,
    noRouteList,
    discoveryLeave(),
  ).then((entry) => {
    order.push("resolved");
    return entry;
  });
  const started = [...calls];
  // Every answer but the held list's has come in.
  await setImmediate();
  order.push("released");
  held.resolve();
  assert.deepEqual(await pending, {
    kind: "publication",
    publication: readTarget,
  });
  assert.deepEqual(started, ["listAgentSessions", "listBranches"]);
  assert.deepEqual(order, ["released", "resolved"]);
});

test("where branch sandboxes are off, a ready branch shows its publication while the agent reads never answer, and starts none", async () => {
  const { double, calls } = reads({
    branches: [branchRow("main", { latestPublicationId: "ready" })],
  });
  // An agent read that starts wins the race below, and never answers.
  const started = Promise.withResolvers<string>();
  const never = new Promise<never>(() => undefined);
  double.listAgentSessions = () => {
    started.resolve("an agent read started");
    return never;
  };
  double.getAgentBranch = () => {
    started.resolve("an agent read started");
    return never;
  };
  const first = await Promise.race([
    resolveEntry(
      agentAddress(agentBranch({ name: "main" })),
      double,
      noRouteList,
      undefined,
    ),
    started.promise,
  ]);
  assert.deepEqual(first, {
    kind: "publication",
    publication: readTarget,
  });
  assert.deepEqual(calls, ["listBranches", "getPublication"]);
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
    resolveEntry(agentAddress(branch), double, noRouteList, discoveryLeave()),
    (error) => error === unavailable,
  );
  assert.deepEqual(calls, ["listBranches", "getAgentBranch"]);
});
