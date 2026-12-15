import assert from "node:assert/strict";
import test from "node:test";

import { OWN, previewJobs } from "./helpers/pr_previews_scripts.js";
import { permittedSteps } from "./helpers/workflow_conditions.js";

function context(workflow: string) {
  return {
    eventName: "workflow_run",
    event: { workflow_run: { name: workflow } },
    repository: OWN,
  };
}

for (const [workflow, deploy, close, deployName, reportName] of [
  [
    "Site",
    "deploy-site",
    "close-site",
    "Deploy site preview",
    "Report the site preview",
  ],
  [
    "Catalogue Preview",
    "deploy-preview",
    "close-preview",
    "Deploy Mokly preview",
    "Report the Mokly preview",
  ],
] as const) {
  for (const [jobId, name, check] of [
    [deploy, deployName, "open"],
    [close, "Delete Cloudflare Pages PR deployments", "closed"],
    [close, "Mark preview inactive", "still-closed"],
    ["report", reportName, "open"],
  ] as const) {
    test(`${jobId}: ${name} runs only for a current pull request`, () => {
      const job = previewJobs[jobId]!;
      const write = job.steps.find((step) => step.name === name);
      assert.ok(write, `${jobId} must contain ${name}`);
      const current = permittedSteps(job, context(workflow), {
        closed: { current: "true" },
        [check]: { current: "true" },
      });
      assert.equal(current.includes(write), true, "current pull request");
      const stale = permittedSteps(job, context(workflow), {
        closed: { current: "true" },
        [check]: { current: "false" },
      });
      assert.equal(stale.includes(write), false, "stale pull request");
    });
  }

  test(`report: ${workflow} checks the pull request only if its deploy did not find it stale`, () => {
    const job = previewJobs.report!;
    const accepted = permittedSteps(job, context(workflow), {
      open: { current: "true" },
    });
    const reports = job.steps.filter((step) =>
      ["Report the site preview", "Report the Mokly preview"].includes(
        step.name ?? "",
      ),
    );
    assert.deepEqual(
      reports
        .filter((step) => accepted.includes(step))
        .map((step) => step.name),
      [reportName],
    );
    const stale = permittedSteps(
      job,
      {
        ...context(workflow),
        needsOutputs: { [deploy]: { current: "false" } },
      },
      { open: { current: "true" } },
    );
    assert.equal(
      stale.some((step) => step.id === "open"),
      false,
    );
    assert.deepEqual(
      reports.filter((step) => stale.includes(step)),
      [],
    );
  });
}
