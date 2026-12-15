import assert from "node:assert/strict";
import { test } from "node:test";

import type { AgentBranch } from "../../api/types";
import { agentStageSource } from "../../viewer/agent-stage";

import { agentBranch } from "./agent-fixtures";
import { publication } from "./fixtures";

type Sandbox = AgentBranch["sandbox"];
const online = { id: "link", online: true, serve: "ready" } as const;
const own = publication({ id: "agent-ready", branch: "agent/topic" });
const start = publication({ id: "start-ready", branch: "main" });

function withSandbox(
  state: Sandbox["state"],
  link: Sandbox["link"] = online,
): AgentBranch {
  return agentBranch({ sandbox: { state, step: null, link } });
}

for (const state of ["starting", "running"] as const) {
  test(`a ${state} sandbox with an online ready link takes the live stage`, () => {
    const agent = withSandbox(state);
    assert.deepEqual(agentStageSource(agent, undefined, own), { kind: "live" });
  });
}

for (const state of ["paused", "lost"] as const) {
  test(`a ${state} sandbox takes the agent branch publication`, () => {
    const agent = withSandbox(state);
    assert.deepEqual(agentStageSource(agent, undefined, own, start), {
      kind: "publication",
      publication: own,
    });
  });
}

for (const [name, link] of [
  ["no link", null],
  ["an offline link", { ...online, online: false }],
  ["a link whose serve is starting", { ...online, serve: "starting" }],
  ["a link whose serve stopped", { ...online, serve: "stopped" }],
  ["a link that has not reported serve", { ...online, serve: null }],
] as const) {
  test(`a starting sandbox with ${name} keeps its publication`, () => {
    const agent = withSandbox("starting", link);
    assert.deepEqual(agentStageSource(agent, undefined, own), {
      kind: "publication",
      publication: own,
    });
  });
}

test("the stage takes the start branch publication when the agent branch has none", () => {
  const agent = withSandbox("paused");
  assert.deepEqual(agentStageSource(agent, undefined, undefined, start), {
    kind: "publication",
    publication: start,
  });
});

test("the stage is unpublished when neither branch has a ready publication", () => {
  const agent = withSandbox("lost");
  assert.deepEqual(agentStageSource(agent), { kind: "unpublished" });
});
