import type { GitHubRequest } from "./ci-timing-jobs.mjs";

/** The `--runs` count of a refresh command, from 1 to 100, and 5 by default. */
export function runCount(argv: readonly string[], command: string): number;

/** The GitHub API request of a refresh of `repository`, with a token from the environment or `gh`. */
export function githubRequest(repository: string): GitHubRequest;

/** The IDs of the newest green runs of pushes to `main` of the workflow file, newest first. */
export function greenMainRuns(
  request: GitHubRequest,
  count: number,
  workflow: string,
): Promise<string[]>;

/** The plain-text log of one Actions job. */
export function jobLog(request: GitHubRequest, jobId: number): Promise<string>;
