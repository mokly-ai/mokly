import { agentName } from "./agent-session";
import { publication } from "./publications";

/**
 * The repository that Cal added to the desktop app in local mode, its
 * checkouts and the words of local mode. The repository is the clone of the
 * project that the cloud drawings show, so its `origin` remote and its
 * configuration path match Mokly Cloud, and the switcher lists that
 * project's branches beside the checkouts.
 */

/** The repository folder, by the name the app gives it: its folder's name. */
export const localRepository = {
  name: "mokly-cloud",
  folder: "~/code/mokly-cloud",
} as const;

/** Whether a checkout's hidden `mokly` host runs, or stopped while idle. */
export type HostState = "running" | "stopped";

/** One checkout of the repository: a Git worktree with its branch. */
export interface LocalCheckout {
  id: string;
  branch: string;
  folder: string;
  host: HostState;
}

/**
 * The checkouts that `git worktree list` gives, in its order: the main
 * worktree first, then the linked ones that Conductor, T3 Code and the app's
 * own New worktree made. Cal reads `calummoore/sydney-v1`.
 */
export const checkouts = [
  {
    id: "main",
    branch: "main",
    folder: localRepository.folder,
    host: "stopped",
  },
  {
    id: "sydney",
    branch: publication.branch,
    folder: "~/conductor/workspaces/mokly-cloud/sydney",
    host: "running",
  },
  {
    id: "pricing",
    branch: "calummoore/pricing-cards",
    folder: "~/.t3/worktrees/mokly-cloud/pricing-cards",
    host: "running",
  },
  {
    id: "dark-mode",
    branch: "calummoore/dark-mode",
    folder:
      "~/Library/Application Support/Mokly/worktrees/mokly-cloud/dark-mode",
    host: "stopped",
  },
] as const satisfies readonly LocalCheckout[];

/** The checkout that Cal reads. */
export const shownCheckout = checkouts[1];

/** The configuration name that the Config path field holds before a read. */
export const defaultConfiguration = "mokly.config.json";

/** The configurations that `git ls-files` finds in the repository. */
export const configurations = [
  "mokly.config.json",
  "apps/site/mokly.config.json",
  "docs/mockups/mokly.config.json",
] as const;

/** The branch and folder of the worktree that New worktree makes. */
export const newWorktree = {
  branch: "calummoore/hero-copy",
  from: "main",
  prompt: "Rewrite the hero copy for the launch",
  folder: "~/Library/Application Support/Mokly/worktrees/mokly-cloud/hero-copy",
} as const;

/** The versions that the CLI states name. */
export const cliVersions = {
  floor: "0.31.0",
  older: "0.30.0",
  newer: "0.34.0",
} as const;

/** The host's message after it failed to start. */
export const hostFailure =
  "mokly.config.json: unknown field `entires` at line 4, column 3";

/** The output of the failed setup of a new worktree. */
export const setupOutput =
  "npm ERR! code ERESOLVE\nnpm ERR! Could not resolve dependency: peer react@19.2.0";

/** The commits of the shown checkout that are not on GitHub. */
export const unpushedCommits = 2;

/** The words of local mode. */
export const localCopy = {
  /** The pill's mark while the checkout's screens are live. */
  local: "Local",
  states: {
    starting: "Starting",
    stopped: "Stopped",
    live: "Live",
  },
  group: "Local",
  signIn: "Sign in",
  addRepository: "Add repository",
  host: {
    starting: "Starting Mokly",
    failed: "Mokly couldn’t start",
    retry: "Try again",
    missing: "Install Mokly in this checkout",
    missingDetail: "Run npm install in this checkout, then try again.",
    old: "Update Mokly in this checkout",
    oldDetail:
      "This app needs @mokly/mokly " +
      cliVersions.floor +
      " or later. This checkout has " +
      cliVersions.older +
      ".",
    new: "Update the Mokly app",
    newDetail:
      "This checkout has @mokly/mokly " +
      cliVersions.newer +
      ", which needs a newer app.",
    update: "Check for updates",
  },
  switcher: {
    search: "Find a branch or checkout",
    signedOut: "Sign in to open this project’s published branches.",
    offline: "You’re offline",
  },
  firstRun: {
    title: "Add a repository",
    choose: "Choose folder",
    signIn: "Sign in",
    configurations: "Choose a configuration",
    open: "Open",
    another: "Choose another folder",
    none: "Add a Mokly configuration",
    noneDetail: (repository: string) =>
      "Add mokly.config.json to " + repository + ", then try again.",
    retry: "Try again",
  },
  agent: {
    subscription: agentName + " Max · cal@example.com",
    apiKey: "API key · billed per use",
    signedOut: "Sign in to " + agentName,
    signedOutDetail: "Run claude /login in a terminal, then try again.",
    retry: "Try again",
  },
  start: {
    place: "Where " + agentName + " works",
    local: "Local checkout",
    worktree: "New worktree",
    cloud: "Cloud",
    startFrom: "Start from",
    localDetail: (branch: string) => branch,
    worktreeDetail: "A new branch in its own folder",
    cloudDetail: "A new agent branch on Mokly Cloud",
    cloudSignedOut: "Sign in to use Cloud",
    unpushed: (count: number) =>
      String(count) +
      " commits aren’t pushed. Cloud starts from the pushed commit.",
    /** What a draft's empty session says, by the chosen place. */
    draft: {
      local: (branch: string) =>
        agentName + " works on " + branch + " in this checkout.",
      worktree: (from: string) =>
        agentName +
        " works on a new branch from " +
        from +
        ", in its own folder.",
      cloud: (branch: string) =>
        agentName + " works on a new agent branch from " + branch + ".",
    },
    preparing: "Preparing the worktree…",
    steps: [
      "Created the branch " + newWorktree.branch,
      "Installing dependencies",
      "Starting Mokly",
    ],
    failed: "Setup failed",
    stageNote: (branch: string) =>
      "Screens of " + branch + " until the new worktree starts",
  },
} as const;
