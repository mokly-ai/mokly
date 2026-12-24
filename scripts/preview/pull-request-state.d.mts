/** The parts of the `actions/github-script` context that the check reads. */
export interface PullRequestStateOptions {
  github: {
    rest: {
      pulls: {
        get(request: {
          owner: string;
          repo: string;
          pull_number: number;
        }): Promise<{
          data: { state: string; head?: { sha?: string } | null };
        }>;
      };
    };
  };
  context: { repo: { owner: string; repo: string } };
  core: {
    notice(message: string): void;
    setOutput(name: string, value: string): void;
  };
  /** `PULL_REQUEST`, `HEAD_SHA`, and `EXPECTED_STATE`, `open` or `closed`. */
  env: Readonly<Record<string, string | undefined>>;
}

/**
 * Set the step output `current` to whether the pull request is in the
 * expected state at the expected head commit, and resolve to that value. When
 * it is, set the step output `branch` to its Cloudflare branch, `pr-<number>`.
 */
export function checkPullRequestState(
  options: PullRequestStateOptions,
): Promise<boolean>;
