/**
 * The words of a reference's view sandbox, as `viewer-chrome-live-stage.md`
 * gives them: the start's title and steps, each refused or failed start, and
 * the one line of a reader without member access. The minutes refusal takes
 * the spent notice's own line and action, because the same pool is spent.
 */
export const viewSandboxCopy = {
  /** The title over the setup steps while the sandbox starts. */
  starting: "Opening live screens",
  steps: {
    cloning: (repository: string) => `Cloning ${repository}`,
    installing: "Installing dependencies",
    screens: "Starting live screens",
  },
  failed: "The live screens couldn’t start",
  repository: {
    title: "Mokly can’t reach this repository",
    detail: "Check the GitHub installation, then try again.",
  },
  minutes: (date: string) => `Live screens resume on ${date}`,
  retry: "Try again",
  /** What a reader without member access reads in the stage. */
  nothing: "Nothing to show yet",
} as const;
