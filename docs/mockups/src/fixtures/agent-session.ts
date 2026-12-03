import { githubAccounts, members, sample } from "./product";
import { billing } from "./product-states";
import { publication } from "./publications";

/**
 * Mockup-only facts of an agent session, which the agents panel drawings
 * show. Cal runs Claude on the branch that he reads. The session started at
 * the commit of the publication on screen, and Claude edits the hero action
 * of the sample screen in two files. Never import these into the app.
 */

/** The agents that a session can run, in the order the start choice lists them. */
export const agentNames = ["Claude", "Codex"] as const;

/** Cal's session: its agent, who started it, its branch and its first commit. */
export const session = {
  agent: agentNames[0],
  starter: members[0].name,
  branch: publication.branch,
  base: publication.sha,
} as const;

/**
 * The project of the workspace's public repository, `mokly-ai/mokly`, where
 * a Free workspace runs sessions, because a private project on Free starts
 * none.
 */
export const publicProject = "Mokly";

/** Alex's session on the same branch, which Cal can read but not change. */
export const otherSession = {
  agent: agentNames[0],
  starter: members[1].name,
} as const;

/**
 * The default branch of the repository, where Publish opens a pull request,
 * and the pull request that Publish opened from its new branch.
 */
export const defaultBranch = {
  name: "main",
  pullRequest: {
    number: "#5",
    branch: "mokly/hero-primary-action",
    url: "https://github.com/" + sample.repository + "/pull/5",
  },
} as const;

/** The commit that Publish made, with its page on GitHub. */
export const publishedCommit = {
  sha: "3e1f9a4",
  url: "https://github.com/" + sample.repository + "/commit/3e1f9a4",
} as const;

/**
 * The publication of Sam's pull request from a fork, which the repository's
 * own CI uploaded, so the viewer shows it while no session can start there.
 */
export const forkPublication = {
  published: "Published 16 Sep",
  sha: "5b8e0c1",
} as const;

/** The App installation page where an owner of the account reviews a permission. */
export const installationPage = githubAccounts[0].manageUrl;

/** One step that the agent reports while a turn runs. */
export interface AgentStep {
  verb: string;
  target: string;
}

/** One line of a diff: its kind and its text, with the mark in front. */
export type DiffLine = readonly ["add" | "del" | "same", string];

/** One file that the session changed, with its diff. */
export interface ChangedFile {
  path: string;
  lines: readonly DiffLine[];
}

/** The two files that Claude changed. */
export const changedFiles: readonly ChangedFile[] = [
  {
    path: "src/screens/home.tsx",
    lines: [
      ["same", '  <Hero title="Home">'],
      ["del", '-   <Button tone="secondary">Get started</Button>'],
      ["add", '+   <Button tone="primary">Get started</Button>'],
      ["same", "  </Hero>"],
    ],
  },
  {
    path: "src/styles/hero.css",
    lines: [
      ["same", "  .hero-action {"],
      ["del", "-   min-width: 128px;"],
      ["add", "+   min-width: 160px;"],
      ["same", "  }"],
    ],
  },
];

/**
 * The element that Cal picked on the stage, which his message references:
 * the hero's Button, with the prop the turn changes and its source file,
 * which Inspect shows while it is selected.
 */
export const picked = {
  component: "Button",
  props: [{ name: "tone", value: '"secondary"' }],
  source: changedFiles[0].path,
} as const;

/** The turn that the drawings show, finished, running or cut short. */
export const turn = {
  prompt: "Make this the primary action, and a little wider",
  steps: [
    { verb: "Read", target: changedFiles[0].path },
    { verb: "Edited", target: changedFiles[0].path },
    { verb: "Edited", target: changedFiles[1].path },
  ],
  /** The step that runs while the reply streams. */
  running: { verb: "Editing", target: changedFiles[0].path },
  reply: "Done. The hero’s Get started button is now primary and 160 px wide.",
  /** The reply as far as it streamed when the drawing was made. */
  streamed:
    "The hero’s Get started button uses the secondary tone. I’ll switch it to primary and widen it",
} as const satisfies {
  prompt: string;
  steps: readonly AgentStep[];
  running: AgentStep;
  reply: string;
  streamed: string;
};

/** The words of the panel, its states and its controls. */
export const agentCopy = {
  /** The panel's name, which the bar's control and its region carry. */
  panel: "Agent",
  start: {
    title: "Ask an agent to change this branch",
    choice: "Agent",
    action: "Start session",
    sessions: "Sessions on this branch",
  },
  states: {
    starting: "Starting",
    ready: "Ready",
    working: "Working",
    stopped: "Stopped",
  },
  progress: {
    start: "Start the session",
    install: "Install dependencies",
    open: "Open the screens",
    starting: "Starting the session",
    installing: "Installing dependencies",
  },
  composer: {
    label: "Ask " + session.agent,
    placeholder: "Pick an element, then ask",
    pick: "Pick an element",
    /** What the composer says while a pick runs, beside the way to end it. */
    picking: "Pick an element on a frame",
    cancelPick: "Cancel",
    send: "Send",
    stop: "Stop",
    remove: "Remove " + picked.component,
  },
  started: "Started at",
  stopped: "You stopped this turn.",
  reader: otherSession.starter + " runs this session.",
  /** A reviewer's panel, which follows sessions and starts none. */
  reviewer: "Follow a session on this branch",
  failed: {
    title: session.agent + " couldn’t finish this turn",
    action: "Try again",
  },
  lost: {
    title: "This session stopped",
    detail: "Its unpublished changes are lost.",
    action: "Start a new session",
  },
  noLogin: {
    title: "Connect " + session.agent + " to send a message",
    detail: "Your trial credit is used.",
    action: "Connect " + session.agent,
  },
} as const;

/** The words of Publish and of each of its results. */
export const publishCopy = {
  action: (branch: string) => "Publish to " + branch,
  working: "Publishing…",
  busy: "Publishing the change",
  opensPullRequest: "Opens a pull request",
  published: (branch: string) => "Published to " + branch,
  opened: "Opened pull request " + defaultBranch.pullRequest.number,
  commit: "View commit",
  pullRequest: "View pull request",
  moved: {
    cause: session.branch + " has new commits.",
    action: "Update session",
  },
  protected: {
    cause: session.branch + " is protected, so GitHub refused the commit.",
    action: "Open pull request",
  },
  permission: {
    cause: "The Mokly app can’t change files in " + sample.repository + " yet.",
    guide: "Review the permission on GitHub",
  },
} as const;

/** The words of a start that the plan or the branch refuses. */
export const refusalCopy = {
  plan: {
    title: billing.copy.privateSession,
    action: "Open billing",
  },
  fork: {
    title: "This pull request is from a fork",
    detail: "Sessions run on branches of " + sample.repository + ".",
    action: "Choose another branch",
  },
} as const;
