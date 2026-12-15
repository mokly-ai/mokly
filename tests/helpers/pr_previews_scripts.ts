import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

import { parse } from "yaml";

import { repositoryRoot } from "./fixture.js";
import type { ConditionStep } from "./workflow_conditions.js";

export const OWN = "mokly-ai/mokly";
/** The head commit of the build run. */
export const HEAD = "a".repeat(40);
export const OTHER_HEAD = "b".repeat(40);

interface Step extends ConditionStep {
  with?: { script?: string };
}
/** The jobs of the trusted preview workflow. */
export const previewJobs = (
  parse(
    await fs.readFile(
      path.join(repositoryRoot, ".github/workflows/pr-previews.yml"),
      "utf8",
    ),
  ) as { jobs: Record<string, { steps: Step[] }> }
).jobs;

/** The step of a job of the PR workflow that runs a script. */
export function step(job: string, id: string): Step {
  const found = previewJobs[job]!.steps.find((step) => step.id === id);
  assert.ok(found?.with?.script, `${job} must have the ${id} script`);
  return found;
}

/** The script of a step of the PR workflow. */
export const script = (job: string, id: string) => step(job, id).with!.script!;

export interface Pull {
  state: string;
  head: { sha: string; repo: { full_name: string } | null };
}

/** A pull request as the API returns it. */
export const pull = (state: string, sha = HEAD, repository = OWN): Pull => ({
  state,
  head: { sha, repo: { full_name: repository } },
});

/** Run a script of the PR workflow against a fake API and a fake record. */
export async function run(
  source: string,
  options: {
    readonly record?: unknown;
    readonly env?: Readonly<Record<string, string>>;
    readonly pull?: Pull;
    readonly pullRequests?: readonly { readonly number: number }[];
    /** The conclusion of the build run; `success` unless given. */
    readonly conclusion?: string;
  },
) {
  const outputs: Record<string, string> = {};
  const failures: string[] = [];
  const notices: string[] = [];
  const requests: number[] = [];
  const AsyncFunction = Object.getPrototypeOf(async () => {})
    .constructor as new (
    ...args: string[]
  ) => (...args: unknown[]) => Promise<void>;
  await new AsyncFunction(
    "require",
    "github",
    "context",
    "core",
    "process",
    source,
  )(
    () => ({
      readFileSync: () => {
        if (options.record === undefined) throw new Error("ENOENT");
        return JSON.stringify(options.record);
      },
    }),
    {
      rest: {
        pulls: {
          get: async ({ pull_number }: { pull_number: number }) => {
            requests.push(pull_number);
            assert.ok(options.pull, "the script read a pull request");
            return { data: options.pull };
          },
        },
      },
    },
    {
      repo: { owner: "mokly-ai", repo: "mokly" },
      payload: {
        workflow_run: {
          head_sha: HEAD,
          conclusion: options.conclusion ?? "success",
          pull_requests: options.pullRequests ?? [],
        },
      },
    },
    {
      setOutput: (name: string, value: string) => (outputs[name] = value),
      setFailed: (message: string) => failures.push(message),
      notice: (message: string) => notices.push(message),
    },
    { env: { RECORD_FOUND: "true", ...options.env } },
  );
  return { outputs, failures, notices, requests };
}
