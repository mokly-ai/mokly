import { spawnSync } from "node:child_process";
import { parseArgs } from "node:util";

import { githubJson } from "./ci-timing-jobs.mjs";

const DEFAULT_RUNS = 5;
const MAX_RUNS = 100;

/**
 * The `--runs` option of a refresh command: a whole number from 1 to 100, and
 * 5 when the option is missing. The usage error names `command`.
 */
export function runCount(argv, command) {
  const { values } = parseArgs({
    args: argv,
    options: { runs: { type: "string", default: String(DEFAULT_RUNS) } },
    strict: true,
    allowPositionals: false,
  });
  const count = Number(values.runs);
  if (!Number.isInteger(count) || count < 1 || count > MAX_RUNS)
    throw new Error(
      `usage: ${command} -- [--runs {n}], where n is 1 to ${MAX_RUNS}`,
    );
  return count;
}

function githubToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  const token = spawnSync("gh", ["auth", "token"], { encoding: "utf8" });
  if (token.status !== 0 || !token.stdout.trim())
    throw new Error("set GITHUB_TOKEN or sign in with `gh auth login`");
  return token.stdout.trim();
}

/**
 * The GitHub API request of a refresh of `repository`, which the caller
 * chooses: `GITHUB_API_URL` when it is set, and a token from `GITHUB_TOKEN` or
 * `gh auth token`.
 */
export function githubRequest(repository) {
  return {
    fetch: globalThis.fetch,
    apiUrl: process.env.GITHUB_API_URL || "https://api.github.com",
    repository,
    token: githubToken(),
  };
}

/**
 * The IDs of the newest runs of the workflow file `workflow` that a push to
 * `main` started and that passed, newest first.
 */
export async function greenMainRuns(request, count, workflow) {
  const body = await githubJson(
    request,
    `/repos/${request.repository}/actions/workflows/${workflow}/runs?branch=main&event=push&status=success&per_page=${count}`,
  );
  const runs =
    typeof body === "object" &&
    body !== null &&
    Array.isArray(body.workflow_runs)
      ? body.workflow_runs
      : null;
  if (!runs) throw new Error("the workflow runs response has no runs array");
  return runs.flatMap((run) =>
    Number.isInteger(run?.id) ? [String(run.id)] : [],
  );
}

/** The plain-text log of one Actions job. */
export async function jobLog({ fetch, apiUrl, repository, token }, jobId) {
  const requestPath = `/repos/${repository}/actions/jobs/${jobId}/logs`;
  const response = await fetch(`${apiUrl}${requestPath}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "mokly-rust-test-weights",
    },
  });
  if (!response.ok)
    throw new Error(`GitHub GET ${requestPath} failed (${response.status})`);
  return await response.text();
}
