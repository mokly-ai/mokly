import assert from "node:assert/strict";
import { test } from "node:test";

import type { AgentBranch, Project } from "../../api/types";
import type { AgentAccess } from "../../viewer/agent-access";
import { canWake, cloudMachine } from "../../viewer/cloud-machine";
import type { ShownScreens } from "../../viewer/cloud-machine";
import type { AgentBranchEntry, ViewerEntry } from "../../viewer/entry";
import type { ViewSandboxStage } from "../../viewer/view-sandbox";

import { agentBranch } from "./agent-fixtures";
import { publication } from "./fixtures";

/*
 * The cloud machine behind the open reference, as `viewer-chrome-cloud.md`
 * gives it: which references have one, its state, and what its status shows.
 */

const repository = "acme/storefront";
const headSha = "3e1f9a4e8b1c5a93f0d24e6b7a1c8f35e09d4b21";
const link = { id: "link", online: true, serve: "ready" } as const;
const ready = {
  kind: "publication",
  publication: publication({ state: "ready", headSha }),
} as const;
const live: ShownScreens = { kind: "live" };
const published: ShownScreens = { kind: "published", sha: "3e1f9a4" };

/** An agent branch's machine for one sandbox, one stage and its screens. */
function agent(
  sandbox: AgentBranch["sandbox"],
  stage: AgentBranchEntry["stage"],
  shown?: ShownScreens,
) {
  const entry = {
    kind: "agent-branch",
    branch: agentBranch({ sandbox }),
    stage,
  } as const;
  return cloudMachine(entry, repository, shown);
}

/** A view sandbox's machine for one stage and its screens. */
function view(sandbox: ViewSandboxStage, shown?: ShownScreens) {
  return cloudMachine(
    {
      kind: "view-sandbox",
      reference: { kind: "branch", name: "topic" },
      commit: null,
      sandbox,
    },
    repository,
    shown,
  );
}

test("a running agent sandbox says what the stage shows", () => {
  const sandbox = { state: "running", step: null, link } as const;
  assert.deepEqual(agent(sandbox, { kind: "live" }, live), {
    state: "running",
    showing: "live",
  });
  assert.deepEqual(agent({ ...sandbox, link: null }, ready, published), {
    state: "running",
    showing: "published",
  });
});

test("a stage that does not show its screens yet, or could not, names none", () => {
  const sandbox = { state: "running", step: null, link } as const;
  assert.deepEqual(agent(sandbox, { kind: "live" }), { state: "running" });
  const paused = { state: "paused", step: null, link: null } as const;
  assert.deepEqual(agent(paused, ready), { state: "paused" });
});

test("live screens on the stage say that the machine runs before its start ends", () => {
  assert.equal(
    agent({ state: "starting", step: null, link }, { kind: "live" })?.state,
    "running",
  );
});

test("a starting agent sandbox lists its setup steps", () => {
  const machine = agent(
    { state: "starting", step: "installing", link: null },
    ready,
  );
  assert.ok(machine?.state === "starting");
  assert.deepEqual(
    machine.steps.map(({ state }) => state),
    ["done", "running", "waiting"],
  );
  assert.equal(machine.steps[0]?.label, "Cloning acme/storefront");
});

test("a paused agent sandbox names the commit that the stage shows", () => {
  const paused = { state: "paused", step: null, link: null } as const;
  assert.deepEqual(agent(paused, ready, published), {
    state: "paused",
    showing: "published",
    sha: "3e1f9a4",
  });
});

test("a lost sandbox and a refused or failed start have no machine", () => {
  assert.equal(
    agent({ state: "lost", step: null, link: null }, ready),
    undefined,
  );
  assert.equal(view({ kind: "failed" }), undefined);
  assert.equal(view({ kind: "repository" }), undefined);
});

test("a view sandbox starts, also while its resume runs, and then runs", () => {
  const steps = (stage: ViewSandboxStage) => {
    const machine = view(stage);
    assert.ok(machine?.state === "starting");
    return machine.steps.map(({ state }) => state);
  };
  assert.deepEqual(steps({ kind: "starting" }), [
    "running",
    "waiting",
    "waiting",
  ]);
  const sandbox = {
    id: "view",
    projectId: "project",
    reference: { kind: "branch", name: "topic" },
    commit: null,
    headSha,
    sandbox: { state: "paused", step: null, link: null },
  } as const;
  assert.deepEqual(steps({ kind: "starting", sandbox }), [
    "done",
    "done",
    "running",
  ]);
  assert.deepEqual(view({ kind: "live", sandbox }, live), {
    state: "running",
    showing: "live",
  });
});

test("a view sandbox behind stored screens starts, runs under them, and has no machine while paused", () => {
  const behind = (stage: ViewSandboxStage) =>
    cloudMachine(ready, repository, published, stage);
  const sandbox = (state: "starting" | "running" | "paused") =>
    ({
      id: "view",
      projectId: "project",
      reference: { kind: "branch", name: "topic" },
      commit: headSha,
      headSha,
      sandbox: {
        state,
        step: state === "starting" ? "installing" : null,
        link,
      },
    }) as const;
  const starting = behind({ kind: "starting", sandbox: sandbox("starting") });
  assert.ok(starting?.state === "starting");
  assert.deepEqual(
    starting.steps.map(({ state }) => state),
    ["done", "running", "waiting"],
  );
  assert.deepEqual(behind({ kind: "live", sandbox: sandbox("running") }), {
    state: "running",
    showing: "published",
  });
  assert.equal(
    behind({ kind: "starting", sandbox: sandbox("paused") }),
    undefined,
  );
  assert.equal(behind({ kind: "failed" }), undefined);
});

test("a reference that shows its publication has no machine", () => {
  const entries: ViewerEntry[] = [ready, { kind: "loading" }];
  for (const entry of entries)
    assert.equal(
      cloudMachine(entry, repository, published),
      undefined,
      entry.kind,
    );
});

test("only a reader whose message goes through can start a paused machine", () => {
  const access: AgentAccess = {
    kind: "can-start",
    owner: false,
    signInRequired: false,
    spent: null,
  };
  const spent: NonNullable<Project["agentMinutesSpent"]> = {
    plan: "free",
    minutes: 60,
    resetsAt: "2027-01-01T00:00:00Z",
  };
  const free = { access, paused: false, refused: false };
  assert.equal(canWake(free), true);
  assert.equal(canWake({ ...free, paused: true }), false, "paused");
  assert.equal(canWake({ ...free, refused: true }), false, "refused");
  for (const blocked of [
    { ...access, signInRequired: true },
    { ...access, spent },
    { kind: "read-only" },
  ] as const)
    assert.equal(
      canWake({ ...free, access: blocked }),
      false,
      JSON.stringify(blocked),
    );
});
