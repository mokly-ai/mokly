import { alexFiles, turnFiles } from "./agent-files";
import type { ChangedFile } from "./agent-files";
import { members, sample } from "./product";
import { branches, publication } from "./publications";

/**
 * Mockup-only facts of the agents panel, which its drawings show. Cal made
 * the agent branch `calummoore/lisbon-7k2q` from the branch that he reads,
 * and Claude edits the hero action of the sample screen in two files on it.
 * Alex added a session of his own to the same branch. Never import these
 * into the app.
 */

/** The one agent of v1 sessions. */
export const agentName = "Claude";

/** The default branch of the repository, a branch that Mokly did not make. */
export const defaultBranch = branches[0];

/**
 * The agent branch that Cal made from the branch that he reads: its name,
 * its start branch, its repository, the newest publication of its pushed
 * commit, which the stage shows while its sandbox is paused, and the pull
 * request that Open pull request opened from it into its start branch.
 */
export const agentBranch = {
  name: "calummoore/lisbon-7k2q",
  from: publication.branch,
  repository: sample.repository,
  publication: { sha: "3e1f9a4" },
  pullRequest: {
    number: "#5",
    url: "https://github.com/" + sample.repository + "/pull/5",
  },
} as const;

/**
 * What an agent branch's sandbox gives the stage, which the pill and the
 * branch selector's row say in place of a publication's state: its live
 * screens, its start, or nothing while it is paused or lost.
 */
export type SandboxState = "live" | "starting" | "paused";

/** The status tone of each sandbox state, in a pill's or a row's dot. */
export const sandboxTones = {
  live: "success",
  starting: "neutral",
  paused: "neutral",
} as const satisfies Record<SandboxState, "neutral" | "success">;

/** An agent branch as the branch selector lists it, with its sandbox. */
export interface AgentBranchRef {
  id: string;
  name: string;
  sandbox: SandboxState;
  /** The short SHA of the publication on the stage, while it is paused. */
  sha?: string;
}

/**
 * The project's agent branches, which the branch selector lists among the
 * other branches: Cal's, whose sandbox serves its live screens.
 */
export const agentBranches = [
  { id: "lisbon", name: agentBranch.name, sandbox: "live" },
] as const satisfies readonly AgentBranchRef[];

/**
 * The project of the workspace's public repository, `mokly-ai/mokly`, where
 * a Free workspace runs sessions, because a private project on Free starts
 * none.
 */
export const publicProject = "Mokly";

/** One session of the agent branch: its tab's title and who started it. */
export interface AgentSession {
  id: string;
  title: string;
  starter: string;
}

/** The sessions of the agent branch: Cal's first one, and Alex's. */
export const sessions = {
  wider: { id: "wider", title: "Wider hero button", starter: members[0].name },
  dark: { id: "dark", title: "Dark mode check", starter: members[1].name },
} as const satisfies Record<string, AgentSession>;

/** The kind of a tool call, which its glyph shows. */
export type ToolKind = "read" | "search" | "edit" | "view" | "run";

/** One tool call that the agent reports: its kind, its verb and its target. */
export interface ToolCall {
  kind: ToolKind;
  verb: string;
  target: string;
}

/** One part of a reply's line: text, or a name in mono. */
export type ReplyPart = string | { code: string };

/** The turn that the canonical drawing shows finished. */
export const turn = {
  prompt: "Make the hero’s Get started button primary, and a little wider",
  /** The work that the finished turn folds into one line. */
  work: {
    calls: 7,
    messages: 2,
    kinds: ["read", "search", "edit", "view", "run"],
  },
  reply: "Done. The hero’s Get started button is now primary and 160 px wide.",
  points: [
    ["Changed the button’s tone in ", { code: "src/screens/home.tsx" }, "."],
    ["Widened ", { code: ".hero-action" }, " from 128 px to 160 px."],
    ["Checked Home in light and dark."],
    ["Committed and pushed ", agentBranch.name, "."],
  ],
  time: "1m 48s",
  files: turnFiles,
} as const satisfies {
  prompt: string;
  work: { calls: number; messages: number; kinds: readonly ToolKind[] };
  reply: string;
  points: readonly (readonly ReplyPart[])[];
  time: string;
  files: readonly ChangedFile[];
};

/** Cal's next message, which a refusal at the workspace's limit keeps. */
export const keptMessage = "Give the three cards under the hero one height";

/**
 * The same turn while it runs: what Claude said first, its tool calls so
 * far, the last of which runs, and how long it has worked.
 */
export const runningTurn = {
  said: "I’ll find the hero’s Get started button first.",
  calls: [
    { kind: "read", verb: "Read", target: "src/screens/home.tsx" },
    { kind: "read", verb: "Read", target: "src/styles/hero.css" },
    { kind: "edit", verb: "Editing", target: "src/screens/home.tsx" },
  ],
  time: "24s",
} as const satisfies {
  said: string;
  calls: readonly ToolCall[];
  time: string;
};

/** The facts of a finished turn, which its log shows. */
export type FinishedTurnFacts = typeof turn | typeof alexDone;

/**
 * Alex's turn in his own session once it finished: he is an admin, not an
 * owner, so the drawings of a notice read by a member who is not an owner
 * show his session.
 */
export const alexDone = {
  prompt: "Check that the hero reads well in dark mode",
  work: { calls: 4, messages: 1, kinds: ["view", "read", "edit"] },
  reply: "The hero reads well in dark mode now.",
  points: [
    ["Raised the contrast of ", { code: ".hero-subtitle" }, " in dark mode."],
    ["Checked Home in dark."],
  ],
  time: "52s",
  files: alexFiles,
} as const satisfies {
  prompt: string;
  work: { calls: number; messages: number; kinds: readonly ToolKind[] };
  reply: string;
  points: readonly (readonly ReplyPart[])[];
  time: string;
  files: readonly ChangedFile[];
};

/** Alex's turn in his own session, which Cal follows while it runs. */
export const alexTurn = {
  prompt: alexDone.prompt,
  said: "I’ll render Home in both schemes and compare the hero.",
  calls: [
    { kind: "view", verb: "Rendered", target: "home · Desktop · Dark" },
    { kind: "read", verb: "Reading", target: "src/styles/hero.css" },
  ],
  time: "12s",
} as const satisfies {
  prompt: string;
  said: string;
  calls: readonly ToolCall[];
  time: string;
};

/**
 * The start of the branch's sandbox: its steps, of which the drawn one runs,
 * so the steps before it are done and the ones after it wait.
 */
export const start = {
  steps: [
    "Created the branch " + agentBranch.name,
    "Cloning " + agentBranch.repository,
    "Installing dependencies",
    "Starting live screens",
  ],
  running: 1,
} as const;

/**
 * The two branches that run turns when the workspace refuses Cal's message
 * at its limit: Alex's branch from the default branch, and another of Cal's,
 * each with the session whose turn runs.
 */
export const runningBranches = [
  {
    id: "porto",
    name: "alex/porto-3fd1",
    from: defaultBranch.name,
    session: "Pricing copy",
  },
  {
    id: "osaka",
    name: "calummoore/osaka-8b2e",
    from: "calummoore/firna-controls",
    session: "Focus ring on cards",
  },
] as const;

/** The time since each other branch's last change, newest first. */
const lastChanges = {
  "calummoore/firna-controls": "40m",
  "alex/onboarding-copy": "2h",
  "calummoore/protocol-docs": "5h",
  "alex/bun-migration": "1d",
  "alex/token-rotation": "3d",
} as const;

/** One row of the New branch dialog's Start from list. */
export interface StartBranch {
  id: string;
  name: string;
  detail: string;
}

/**
 * The Start from list: the branches that the bar's branch selector lists,
 * the shown branch first, then the default branch, then the rest by their
 * last change, each with the time since it.
 */
export const startBranches: readonly StartBranch[] = [
  { id: "shown", name: publication.branch, detail: "This branch" },
  { id: "default", name: defaultBranch.name, detail: "Default" },
  ...Object.entries(lastChanges).map(([name, since]) => ({
    id: name,
    name,
    detail: since,
  })),
];
