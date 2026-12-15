import assert from "node:assert/strict";

import { waitForCloudCi } from "../../scripts/verification/cloud-ci-wait.mjs";

export const HEAD = "a".repeat(40);
export const CHECKOUT = "c".repeat(40);
export const OTHER = "d".repeat(40);
const SHARED_ID = "1305675953";
const API = "https://api.example.test/repos/owner/repository/actions";
export const WORKFLOW = `${API}/workflows/cloud-ci.yml`;
const REQUIRED = "Required cloud CI";

interface Run {
  id: number;
  run_number: number;
  status: string;
  conclusion: string | null;
  html_url: string;
  head_sha: string;
  event: string;
  display_title: string;
}
interface Job {
  name: string;
  status: string;
  conclusion: string | null;
}
type Answer<T> = readonly T[] | number;

interface Scenario {
  /** The status of each workflow lookup; the last one repeats. */
  workflow?: readonly number[];
  /** One answer for each read of the run list; the last one repeats. */
  runs?: readonly Answer<Run>[];
  /** For each run ID, one job list for each read; the last one repeats. */
  jobs?: Readonly<Record<number, readonly (readonly Job[])[]>>;
  env?: Readonly<Record<string, string | undefined>>;
}

export function run(number: number, fields: Partial<Run> = {}): Run {
  return {
    id: 1000 + number,
    run_number: number,
    status: "completed",
    conclusion: "success",
    html_url: `https://github.example.test/runs/${1000 + number}`,
    head_sha: HEAD,
    event: "pull_request",
    display_title: `Cloud CI pull_request ${CHECKOUT}`,
    ...fields,
  };
}

export function job(
  status: string,
  conclusion: string | null,
  name = REQUIRED,
) {
  return { name, status, conclusion };
}

function next<T>(answers: T[]): T {
  return answers.length > 1 ? answers.shift()! : answers[0]!;
}

/** Run the wait against a fake API and a fake clock that each sleep moves. */
export async function wait(scenario: Scenario) {
  const requests: { url: string; authorization: string | null }[] = [];
  const workflows = [...(scenario.workflow ?? [200])];
  const runs = [...(scenario.runs ?? [[run(7)]])];
  const jobs = new Map(
    Object.entries(scenario.jobs ?? {}).map(([id, list]) => [
      `${API}/runs/${id}/jobs?filter=latest&per_page=100`,
      [...list],
    ]),
  );
  const start = Date.UTC(2026, 11, 14);
  let clock = start;
  let sleeps = 0;
  let stdout = "";
  let stderr = "";
  const fetch = async (input: string, init: RequestInit) => {
    requests.push({
      url: input,
      authorization: new Headers(init.headers).get("Authorization"),
    });
    if (input === WORKFLOW)
      return Response.json({ id: 1 }, { status: next(workflows) });
    if (input.startsWith(`${WORKFLOW}/runs?`)) {
      const answer = next(runs);
      return typeof answer === "number"
        ? new Response("{}", { status: answer })
        : Response.json({ workflow_runs: answer });
    }
    const list = jobs.get(input);
    assert.ok(list, input);
    return Response.json({ jobs: next(list) });
  };
  const status = await waitForCloudCi({
    env: {
      GITHUB_TOKEN: "token-value",
      GITHUB_REPOSITORY: "owner/repository",
      GITHUB_REPOSITORY_ID: SHARED_ID,
      GITHUB_EVENT_NAME: "pull_request",
      GITHUB_API_URL: "https://api.example.test",
      GITHUB_SHA: CHECKOUT,
      CLOUD_CI_COMMIT: HEAD,
      ...scenario.env,
    },
    fetch,
    sleep: async (milliseconds) => {
      sleeps += 1;
      clock += milliseconds;
    },
    now: () => clock,
    write: {
      stdout: (text) => (stdout += text),
      stderr: (text) => (stderr += text),
    },
  });
  const minutes = (clock - start) / 60_000;
  return { status, requests, sleeps, minutes, stdout, stderr };
}
