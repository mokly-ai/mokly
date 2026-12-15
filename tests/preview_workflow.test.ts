import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { parse } from "yaml";

import { prepareHosting } from "../scripts/preview/hosting.mjs";

interface Step {
  uses?: string;
  with?: Record<string, unknown>;
  env?: Record<string, string>;
  run?: string;
}
interface Job {
  if?: string;
  permissions?: Record<string, string>;
  steps: Step[];
  env?: Record<string, string>;
  with?: Record<string, unknown>;
  "timeout-minutes"?: number;
}
interface Workflow {
  on: Record<string, unknown>;
  permissions: Record<string, string>;
  jobs: Record<string, Job>;
  env?: Record<string, string>;
}
async function workflow(name: string): Promise<Workflow> {
  return parse(
    await fs.readFile(`.github/workflows/${name}`, "utf8"),
  ) as Workflow;
}

/**
 * The mokabook preview jobs: the main deploy, the build and the close record
 * of a pull request, the record check, and the trusted PR jobs.
 */
const PAGES_JOBS = {
  "catalogue-preview.yml": ["deploy-main", "build-pr", "close-pr"],
  "pr-previews.yml": ["check", "deploy-preview", "close-preview", "report"],
} as const;
/** The decisions of the record check that start the trusted PR jobs. */
const RECORD_ACTIONS = ["deploy", "close", "report"] as const;
const PULL_REQUEST_EVENTS = [
  "pull_request",
  "pull_request_target",
  "workflow_run",
] as const;

function allowed(
  condition: string,
  event: (typeof PULL_REQUEST_EVENTS)[number],
  action: string,
  fork: boolean,
  release: boolean,
  decision: (typeof RECORD_ACTIONS)[number] = "deploy",
): boolean {
  const head = {
    repo: { full_name: fork ? "contributor/mokly" : "mokly-ai/mokly" },
    ref: release ? "release-please--main" : "feature",
  };
  const github = {
    event_name: event,
    repository: "mokly-ai/mokly",
    event: {
      action,
      pull_request: { head, labels: [] },
      workflow_run: {
        name: "Catalogue Preview",
        event: "pull_request",
        conclusion: "success",
        head_branch: head.ref,
        head_repository: head.repo,
      },
    },
  };
  const expression = condition.replace(
    "github.event.pull_request.labels.*.name",
    "[]",
  );
  return Boolean(
    Function(
      "always",
      "github",
      "startsWith",
      "contains",
      "join",
      "vars",
      "needs",
      `return (${expression})`,
    )(
      () => true,
      github,
      (value: string, prefix: string) => value.startsWith(prefix),
      (value: string, part: string) => value.includes(part),
      (value: string[], separator: string) => value.join(separator),
      { MKC_CLOUD_CUTOVER_ENABLED: "true" },
      { check: { outputs: { action: decision } } },
    ),
  );
}

test("Mokly Pages jobs keep least-privilege credentials and checkout properties", async () => {
  const nodeVersion = (await fs.readFile(".nvmrc", "utf8")).trim();
  const hasSecret = (object: unknown) =>
    /secrets\./u.test(JSON.stringify(object ?? {}));
  let installers = 0;
  for (const [file, names] of Object.entries(PAGES_JOBS)) {
    const value = await workflow(file);
    assert.equal(value.permissions["pull-requests"], undefined, file);
    assert.equal(hasSecret(value.env), false, file);
    for (const name of names) {
      const job = value.jobs[name]!;
      assert.equal(hasSecret(job.env), false);
      assert.equal(hasSecret(job.with), false);
      assert.ok(
        Number.isInteger(job["timeout-minutes"]) && job["timeout-minutes"]! > 0,
      );
      const secretSteps = job.steps.filter(
        (step) => hasSecret(step.env) || hasSecret(step.with),
      );
      for (const step of secretSteps) assert.equal(hasSecret(step.with), false);
      if (
        secretSteps.length ||
        job.permissions?.["pull-requests"] === "write"
      ) {
        assert.ok(job.if);
        for (const event of PULL_REQUEST_EVENTS)
          for (const action of ["opened", "synchronize", "closed"])
            for (const decision of RECORD_ACTIONS)
              assert.equal(
                allowed(job.if, event, action, true, false, decision),
                false,
                `${file}:${name} on ${event} ${action} to ${decision}`,
              );
      }
      if (job.steps.some((step) => step.uses?.includes("checkout@"))) {
        installers++;
        for (const step of job.steps.filter((step) =>
          step.uses?.includes("checkout@"),
        )) {
          assert.equal(step.with?.["fetch-depth"], 0);
          assert.equal(step.with?.["persist-credentials"], false);
        }
        for (const event of PULL_REQUEST_EVENTS)
          if (job.if && allowed(job.if, event, "opened", false, false))
            assert.equal(
              allowed(job.if, event, "opened", false, true),
              false,
              `${file}:${name} on ${event}`,
            );
      }
      for (const step of job.steps) {
        if (step.uses) assert.match(step.uses, /@[a-f0-9]{40}$/);
        if (step.with?.cache)
          assert.equal(step.with["cache-dependency-path"], "package-lock.json");
        if (step.uses?.includes("setup-node@"))
          assert.equal(step.with?.["node-version"], nodeVersion);
      }
    }
  }
  assert.ok(installers > 0);
});

test("host policy preserves its source and gives JSON and generations exact headers", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "mokly-hosting-"));
  try {
    const source = path.join(root, "source");
    const output = path.join(root, "deployment");
    await fs.mkdir(source);
    await fs.writeFile(path.join(source, "index.html"), "site");
    await prepareHosting(source, output);
    assert.equal(
      await fs.readFile(path.join(output, "index.html"), "utf8"),
      "site",
    );
    const headers = await fs.readFile(path.join(output, "_headers"), "utf8");
    assert.match(headers, /X-Content-Type-Options: nosniff/);
    assert.match(
      headers,
      /! Cache-Control\n {2}Cache-Control: public, max-age=31536000, immutable/,
    );
    assert.match(headers, /Content-Type: application\/json; charset=utf-8/);
    assert.deepEqual(await fs.readdir(source), ["index.html"]);
    await assert.rejects(prepareHosting(source, source), /outside/);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
