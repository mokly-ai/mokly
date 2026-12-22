import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { promisify } from "node:util";

import { parse } from "yaml";

import { TESTED_NODE_VERSIONS } from "../packages/mokly/src/version.mjs";
import { RELEASE_VERIFICATION_RUNTIMES } from "../scripts/release/evidence_contract.mjs";

import { repositoryRoot } from "./helpers/fixture.js";

const execute = promisify(execFile);
const PROFILE_SELECTOR = "Select Node verification profile";
const SELECTOR_OUTPUTS = ["viewer-node-matrix", "verification-runtimes"];

interface CiStep {
  readonly id?: string;
  readonly name?: string;
  readonly run?: string;
}

interface CiJob {
  readonly outputs?: Readonly<Record<string, string>>;
  readonly steps?: readonly CiStep[];
}

interface CiWorkflow {
  readonly jobs?: Readonly<Record<string, CiJob>>;
}

test("the Node profile selector adds the Node 24 viewer runtime only for the release profile", async (context) => {
  const { job, step } = await workflowStep("ci.yml", PROFILE_SELECTOR);
  const { id, run } = step;
  assert.ok(id, `"${PROFILE_SELECTOR}" needs an id to publish its outputs`);
  assert.ok(run, `"${PROFILE_SELECTOR}" must run a shell script`);
  for (const output of SELECTOR_OUTPUTS)
    assert.equal(
      job.outputs?.[output],
      `\${{ steps.${id}.outputs.${output} }}`,
      `the selector's job must expose its ${output} output`,
    );
  const minimumTestedNode = TESTED_NODE_VERSIONS[0];
  assert.ok(minimumTestedNode);
  assert.equal(`node-${minimumTestedNode}`, RELEASE_VERIFICATION_RUNTIMES[0]);
  assert.equal(
    `node-${TESTED_NODE_VERSIONS[1]!.split(".")[0]}`,
    RELEASE_VERIFICATION_RUNTIMES[1],
  );
  const [ordinaryRuntime] = RELEASE_VERIFICATION_RUNTIMES;
  for (const profile of [
    { release: false, nodes: [minimumTestedNode], runtimes: [ordinaryRuntime] },
    {
      release: true,
      nodes: RELEASE_VERIFICATION_RUNTIMES.map(nodeLabel),
      runtimes: RELEASE_VERIFICATION_RUNTIMES,
    },
  ]) {
    await context.test(profile.release ? "release" : "ordinary", async () => {
      const output = await runSelector(run, profile.release);
      assert.equal(output["viewer-node-matrix"], JSON.stringify(profile.nodes));
      assert.equal(output["verification-runtimes"], profile.runtimes.join(","));
    });
  }
});

test("release preparation rejects absent evidence returned by older tag scripts", async (context) => {
  const { step } = await workflowStep(
    "release-prepare.yml",
    "Select verification evidence",
  );
  assert.ok(step.run);
  const root = await fs.mkdtemp(
    path.join(os.tmpdir(), "mokly-release-evidence-"),
  );
  context.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.mkdir(path.join(root, "scripts/release"), { recursive: true });
  await fs.writeFile(
    path.join(root, "scripts/release/evidence.mjs"),
    "// Legacy selection returns without a failure.\n",
  );
  const directory = path.join(root, ".context/release-evidence");
  await fs.mkdir(directory, { recursive: true });
  const commit = "a".repeat(40);
  await fs.writeFile(
    path.join(directory, "record.json"),
    JSON.stringify({
      mode: "complete",
      outcome: "absent",
      taggedCommit: commit,
      taggedTree: "b".repeat(40),
      selectedRunId: null,
      selectedRunUrl: null,
      evidenceCommit: null,
      reportCount: 0,
      reason: "no matching CI run",
    }),
  );
  await assert.rejects(
    runBash(step.run, root, {}),
    new RegExp(`Re-run CI on release commit ${commit}`),
  );
});

async function workflowStep(
  file: string,
  name: string,
): Promise<{ job: CiJob; step: CiStep }> {
  const workflow = parse(
    await fs.readFile(
      path.join(repositoryRoot, ".github/workflows", file),
      "utf8",
    ),
  ) as CiWorkflow;
  const [match, ...others] = Object.values(workflow.jobs ?? {}).flatMap((job) =>
    (job.steps ?? [])
      .filter((step) => step.name === name)
      .map((step) => ({ job, step })),
  );
  assert.ok(match, `${file} must have a "${name}" step`);
  assert.equal(others.length, 0, `${file} must have one "${name}" step`);
  return match;
}

function nodeLabel(runtime: string): string {
  return runtime.replace(/^node-/u, "");
}

async function runSelector(
  script: string,
  release: boolean,
): Promise<Readonly<Record<string, string>>> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "mokly-ci-profile-"));
  const outputPath = path.join(root, "output");
  try {
    await runBash(script, repositoryRoot, {
      ...process.env,
      GITHUB_OUTPUT: outputPath,
      RELEASE_PROFILE: String(release),
    });
    const output = await fs.readFile(outputPath, "utf8");
    return Object.fromEntries(
      output
        .trim()
        .split("\n")
        .map((line) => {
          const separator = line.indexOf("=");
          return [line.slice(0, separator), line.slice(separator + 1)];
        }),
    );
  } finally {
    await fs.rm(root, { force: true, recursive: true });
  }
}

async function runBash(
  script: string,
  cwd: string,
  env: NodeJS.ProcessEnv,
): Promise<{ stdout: string; stderr: string }> {
  return await execute(
    "bash",
    ["--noprofile", "--norc", "-e", "-o", "pipefail", "-c", script],
    { cwd, env },
  );
}
