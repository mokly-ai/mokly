import { creditCopy, usage } from "./agent-usage";
import { heads } from "./build-heads";
import { sample } from "./product";
import { buildingPullRequest } from "./publications";

/**
 * The view sandbox of a reference with no ready publication, which a
 * member's stage starts: the stage's words while it starts and when it is
 * refused or fails, and the references the drawings show. A reader without
 * member access gets one line in its place.
 */
export const viewSandboxCopy = {
  /** The title over the setup steps while the sandbox starts. */
  starting: "Opening live screens",
  /** The setup steps, in the order the read reports them. */
  steps: [
    "Cloning " + sample.repository,
    "Installing dependencies",
    "Starting live screens",
  ],
  failed: "The live screens couldn’t start",
  repository: {
    title: "Mokly can’t reach this repository",
    detail: "Check the GitHub installation, then try again.",
  },
  /**
   * The minutes refusal: when the live screens can start again, and the
   * spent notice's own line and action, because the same pool is spent.
   */
  minutes: {
    title: "Live screens resume on " + usage.free.resets,
    detail: creditCopy.spent.detail,
    action: creditCopy.spent.action,
  },
  retry: "Try again",
  /** What a reader without member access reads in the stage. */
  nothing: "Nothing to show yet",
} as const;

/** The short form of a head SHA, as the pill shows it. */
function short(sha: string): string {
  return sha.slice(0, 7);
}

/**
 * A new project's default branch, with nothing published yet: its view
 * sandbox checks out the head that its first build checks out too.
 */
export const viewBranch = {
  name: heads.setup.branch,
  sha: short(heads.setup.head),
} as const;

/** Cal's pull request #2, with nothing published yet. */
export const viewPullRequest = {
  ...buildingPullRequest,
  sha: short(heads.pullRequest.head),
} as const;
