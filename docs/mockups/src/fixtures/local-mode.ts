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

/** The repositories that Cal added, in the order he added them. */
export const repositories = [
  localRepository,
  { name: "firna-ui", folder: "~/code/firna-ui" },
] as const;

/**
 * A folder that is in no Git repository, such as an extracted archive of the
 * repository, which the reader can pick in the folder dialog.
 */
export const outsideGitFolder = "~/Downloads/mokly-cloud-main";

/** Where the app's New worktree keeps its worktrees, by repository. */
const worktrees =
  "~/Library/Application Support/Mokly/worktrees/" + localRepository.name;

/**
 * Whether a checkout's hidden `mokly` host runs, starts, or stopped while
 * idle.
 */
export type HostState = "running" | "starting" | "stopped";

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
    host: "starting",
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
    folder: worktrees + "/calummoore/dark-mode",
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

/**
 * A Config path that the reader typed and the checkout does not track, and
 * the one configuration that the checkout tracks, which the step then offers.
 */
export const untrackedConfiguration = {
  typed: "apps/web/mokly.config.json",
  found: [configurations[1]],
} as const;

/**
 * The worktree that New worktree makes from the shown checkout's branch. Its
 * branch is the slug of the first message, after the start branch's first
 * path segment, and it sits in a folder of that branch's name.
 */
export const newWorktree = {
  branch: "calummoore/rewrite-the-hero-copy",
  from: publication.branch,
  prompt: "Rewrite the hero copy",
  folder: worktrees + "/calummoore/rewrite-the-hero-copy",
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
    noProject: "Create a project to publish this repository’s branches.",
    createProject: "Create project",
    /** The cloud switcher's failure, when a read of Mokly gets a failure. */
    failed: "Branches couldn’t load",
  },
  repositories: "Repositories",
  firstRun: {
    title: "Add a repository",
    choose: "Choose folder",
    signIn: "Sign in",
    configurations: "Choose a configuration",
    open: "Open",
    another: "Choose another folder",
    none: "Add a Mokly configuration",
    noneDetail: (folder: string) =>
      "Add mokly.config.json to Git in " + folder + ", then try again.",
    retry: "Try again",
    /** The folder is in no Git repository. */
    notRepository: "Choose a folder in a Git repository",
    /** The app could not read the folder. */
    unreadable: "Mokly couldn’t read this folder",
    /** The cause above Open when the app could not save the repository. */
    addRefused: "Mokly couldn’t add this repository.",
    /** The field's error when the checkout does not track the sent path. */
    untracked: "Choose a mokly.config.json that Git tracks in this checkout.",
  },
  agent: {
    subscription: agentName + " Max · cal@example.com",
    apiKey: "API key · billed per use",
    signedOut: "Sign in to " + agentName,
    signedOutDetail: "Run claude /login in a terminal, then try again.",
    missing: "Install Claude Code",
    missingDetail: "Install or update it, then try again.",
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
    /**
     * What makes Cloud available, by why it is not, in the order in which
     * the picker tests them: a sign-in, a matched project, the reader's
     * right to start agents, the project's repository on Mokly, the reader's
     * GitHub and its token, the project's plan, and the branch on GitHub.
     */
    cloudOff: {
      "signed-out": "Sign in to use Cloud",
      "no-project": "Create a project to use Cloud",
      "no-role": "Ask an owner or admin to make you a member",
      "no-repository": "Connect this repository to use Cloud",
      "no-github": "Connect GitHub to use Cloud",
      "github-again": "Sign in with GitHub again to use Cloud",
      "no-plan": "Upgrade to Team to use Cloud",
      "not-on-github": "Push this branch to use Cloud",
    },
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
