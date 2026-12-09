import assert from "node:assert/strict";
import { test } from "node:test";

import type { AgentBranch } from "../../api/types";
import { agentStageSource } from "../../viewer/agent-stage";

import { agentBranch } from "./agent-fixtures";
import { branch } from "./fixtures";

type Sandbox = AgentBranch["sandbox"];
const online = { id: "link", online: true, serve: "ready" } as const;

function withSandbox(
  state: Sandbox["state"],
  link: Sandbox["link"] = online,
): AgentBranch {
  return agentBranch({ sandbox: { state, step: null, link } });
}

for (const state of ["starting", "running"] as const) {
  test(`a ${state} sandbox with an online ready link takes the live stage`, () => {
    const agent = withSandbox(state);
    const rows = [branch(agent.name, "agent-ready")];
    assert.deepEqual(agentStageSource(agent, rows), { kind: "live" });
  });
}

for (const state of ["paused", "lost"] as const) {
  test(`a ${state} sandbox takes the agent branch publication`, () => {
    const agent = withSandbox(state);
    const rows = [
      branch(agent.name, "agent-ready"),
      branch(agent.startBranch, "start-ready"),
    ];
    assert.deepEqual(agentStageSource(agent, rows), {
      kind: "publication",
      publicationId: "agent-ready",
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
    const rows = [branch(agent.name, "agent-ready")];
    assert.deepEqual(agentStageSource(agent, rows), {
      kind: "publication",
      publicationId: "agent-ready",
    });
  });
}

test("the stage takes the start branch publication when the agent branch has none", () => {
  const agent = withSandbox("paused");
  const rows = [
    branch(agent.name, null),
    branch(agent.startBranch, "start-ready"),
  ];
  assert.deepEqual(agentStageSource(agent, rows), {
    kind: "publication",
    publicationId: "start-ready",
  });
});

test("the stage is unpublished when neither branch has a ready publication", () => {
  const agent = withSandbox("lost");
  assert.deepEqual(agentStageSource(agent, [branch(agent.startBranch, null)]), {
    kind: "unpublished",
  });
});
