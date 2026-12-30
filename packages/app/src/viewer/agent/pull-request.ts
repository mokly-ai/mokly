import type { ApiError } from "../../api/errors";
import { formError } from "../../api/form-error";
import type { AgentBranch } from "../../data/agent-branches";

import { agentCopy } from "./copy";

/**
 * What the branch line offers of the pull request: nothing, Open pull
 * request, or the link to the branch's open pull request.
 */
export type PullRequestOffer =
  | { kind: "none" }
  | { kind: "open" }
  | { kind: "link"; number: number; url: string };

/**
 * The offer of the branch line. An open pull request is linked. Else Open
 * pull request shows once the branch has a commit on GitHub, to a reader who can add a
 * session, while the API can use the reader's GitHub token: a press without
 * it can only fail, and the sign-in notice is the tab's one prompt.
 */
export function pullRequestOffer(input: {
  branch: AgentBranch;
  canAdd: boolean;
  signInRequired: boolean;
}): PullRequestOffer {
  const { branch } = input;
  if (branch.pullRequest?.state === "open") {
    return {
      kind: "link",
      number: branch.pullRequest.number,
      url: branch.pullRequest.url,
    };
  }
  const ready = branch.onGitHub && branch.commits > 0;
  if (!ready || !input.canAdd || input.signInRequired) return { kind: "none" };
  return { kind: "open" };
}

/**
 * What a refused press says above the branch line. A refused GitHub sign-in
 * takes the link exception of the Write failure rule, with no reference. The
 * branch's own reasons have the panel's sentences, and every other reason has
 * its shared copy. `keepsLabel` is whether Open pull request keeps its label,
 * because the same press cannot pass.
 */
export type PullRequestCause =
  { kind: "sign-in" } | { kind: "line"; text: string; keepsLabel: boolean };

const ownCauses: Partial<Record<string, string>> = {
  "pull-request-no-commits": agentCopy.pullRequestRefused.noCommits,
  "start-branch-missing": agentCopy.pullRequestRefused.startBranchMissing,
};

const keepsLabel = new Set([
  "pull-request-no-commits",
  "start-branch-missing",
  "permission-denied",
]);

export function pullRequestCause(error: ApiError): PullRequestCause {
  if (error.reason === "github-sign-in-required") return { kind: "sign-in" };
  return {
    kind: "line",
    text: ownCauses[error.reason] ?? formError(error, {}).message,
    keepsLabel: keepsLabel.has(error.reason),
  };
}
