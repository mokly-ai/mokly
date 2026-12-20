import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { parse } from "yaml";

import { repositoryRoot } from "./helpers/fixture.js";
import { publicWorkflowFiles } from "./helpers/public_workflows.js";
import {
  type ConditionJob,
  permitted,
  privileged,
  workflowRunEvent,
} from "./helpers/workflow_conditions.js";

interface Workflow {
  on: Record<string, unknown>;
  permissions: Record<string, string>;
  jobs: Record<string, ConditionJob>;
}

const fixture = JSON.parse(
  await fs.readFile(
    path.join(repositoryRoot, "tests/fixtures/ci/fork-pull-request.json"),
    "utf8",
  ),
);
const repository: string = fixture.repository.full_name;
const workflows = await Promise.all(
  (await publicWorkflowFiles()).map(async (file) => ({
    name: path.basename(file),
    workflow: parse(
      await fs.readFile(path.join(repositoryRoot, file), "utf8"),
    ) as Workflow,
  })),
);
const ownEvent = structuredClone(fixture);
ownEvent.pull_request.head.repo.full_name = repository;
/** The decisions of the record check that start the PR preview jobs. */
const RECORD_ACTIONS = [
  { action: "deploy" },
  { action: "close" },
  { action: "report" },
];

/** The fork's pull request event as each pull request trigger delivers it. */
function forkEvents(workflow: Workflow) {
  const events: { eventName: string; event: unknown }[] = [];
  for (const eventName of ["pull_request", "pull_request_target"])
    if (eventName in workflow.on) events.push({ eventName, event: fixture });
  const run = workflow.on.workflow_run as { workflows?: string[] } | undefined;
  for (const name of run?.workflows ?? [])
    events.push({
      eventName: "workflow_run",
      event: workflowRunEvent(fixture, name),
    });
  return events;
}

test("fork pull request events cannot enter a secret, environment, or OIDC job", () => {
  let checked = 0;
  for (const { name, workflow } of workflows) {
    const events = forkEvents(workflow);
    if (events.length === 0) continue;
    assert.equal(
      Object.values(workflow.permissions).includes("write"),
      false,
      `${name} must grant writes only inside guarded jobs`,
    );
    for (const [id, job] of Object.entries(workflow.jobs)) {
      if (!privileged(job)) continue;
      for (const { eventName, event } of events)
        for (const outputs of RECORD_ACTIONS) {
          checked++;
          assert.equal(
            permitted(job, { eventName, event, repository, outputs }),
            false,
            `${name}:${id} on ${eventName} to ${outputs.action}`,
          );
        }
    }
  }
  assert.ok(checked > 0);
  // The trusted deploy, removal, and report start for a run of this
  // repository, and only their head repository guards keep a fork out.
  const previews = workflows.find(({ name }) => name === "pr-previews.yml")!;
  for (const [id, outputs] of [
    ["deploy-site", { action: "deploy" }],
    ["close-site", { action: "close" }],
    ["report", { action: "report" }],
  ] as const) {
    const job = previews.workflow.jobs[id]!;
    const own = workflowRunEvent(ownEvent, "Site");
    const run = { eventName: "workflow_run", repository, outputs };
    assert.equal(permitted(job, { ...run, event: own }), true, id);
    const broken = {
      ...job,
      if: job.if!.replace(
        "github.event.workflow_run.head_repository.full_name == github.repository",
        "true",
      ),
    };
    const fork = workflowRunEvent(fixture, "Site");
    assert.equal(permitted(broken, { ...run, event: fork }), true, id);
  }
});

test("public delivery stays off outside the mokly-ai/mokly repository", () => {
  // A same-repository pull request of the temporary public repository.
  const temporary = "mokly-ai/mokly-public-temp";
  const event = structuredClone(ownEvent);
  event.repository.full_name = temporary;
  event.pull_request.head.repo.full_name = temporary;
  const delivery: Readonly<Record<string, readonly string[]>> = {
    "catalogue-preview.yml": [],
    "cloud-pin-trigger.yml": [],
    "desktop-release.yml": ["package"],
    "pr-previews.yml": [],
    "release.yml": ["desktop-tag"],
    "site.yml": [],
  };
  let checked = 0;
  for (const { name, workflow } of workflows) {
    const unprivileged = delivery[name];
    if (!unprivileged) continue;
    for (const [id, job] of Object.entries(workflow.jobs)) {
      const audited = privileged(job) || unprivileged.includes(id);
      if (!audited || (name === "release.yml" && id !== "desktop-tag"))
        continue;
      for (const [eventName, payload] of [
        ["pull_request", event],
        ["pull_request_target", event],
        ["push", event],
        ["workflow_dispatch", event],
        ["workflow_run", workflowRunEvent(event, "Site")],
        ["workflow_run", workflowRunEvent(event, "Catalogue Preview")],
      ] as const)
        for (const outputs of RECORD_ACTIONS) {
          checked++;
          const context = { eventName, event: payload, outputs };
          assert.equal(
            permitted(job, { ...context, repository: temporary }),
            false,
            `${name}:${id} on ${eventName} to ${outputs.action}`,
          );
        }
    }
  }
  assert.ok(checked > 0);
});
