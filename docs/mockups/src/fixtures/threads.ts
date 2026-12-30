import { agentBranch } from "./agent-session";
import type { PersonColor } from "./presence";
import { members } from "./product";
import { branches, publication } from "./publications";

/**
 * The threads of the project, which the Threads panel, the publication pill
 * and the command palette draw. A thread is a named piece of work on one
 * branch, and every member of the project sees each one. Never import these
 * into the app.
 */

/** Who started a thread, as the thread's avatar draws them. */
export interface ThreadPerson {
  name: string;
  initials: string;
  color: PersonColor;
}

const cal: ThreadPerson = {
  name: members[0].name,
  initials: members[0].initials,
  color: "pink",
};

const alex: ThreadPerson = {
  name: members[1].name,
  initials: members[1].initials,
  color: "violet",
};

/** One thread: its title, its one branch, and its newest activity. */
export interface Thread {
  id: string;
  title: string;
  branch: string;
  person: ThreadPerson;
  /** The time since the newest push, message or comment. */
  time: string;
  /** Whether Claude runs a turn on the branch now. */
  working?: boolean;
  /** The drawing that the thread opens. */
  to: string;
}

/** The drawings of the Threads panel and the New thread box. */
export const threadsPath = "app/viewer/threads";
export const newThreadPath = threadsPath + "/new";

/** The name of the project's fixed first row, its default branch. */
export const mainBranchName = branches[0].name;

/** Cal's thread on the agent branch, which most of the drawings show. */
export const heroThread: Thread = {
  id: "hero",
  title: "Wider hero button",
  branch: agentBranch.name,
  person: cal,
  time: "now",
  to: threadsPath,
};

/** Alex's thread on a branch with nothing published yet. */
export const bunThread: Thread = {
  id: "bun",
  title: "Move to Bun",
  branch: "alex/bun-migration",
  person: alex,
  time: "now",
  working: true,
  to: threadsPath + "/unpublished",
};

/** The thread that the New thread box adds, which the drawings type into it. */
export const pricingThread: Thread = {
  id: "pricing",
  title: "Pricing table on mobile",
  branch: "calummoore/pricing-table-on-mobile",
  person: cal,
  time: "now",
  to: threadsPath + "/started",
};

/** The first message that the New thread box's drawings type into it. */
export const pricingPrompt =
  "Stack the pricing columns on phones, with the Team plan first";

/** The drawing of the new thread while its first message starts Claude. */
export const threadStartingPath = threadsPath + "/starting";

/** Cal's thread on the branch that most viewer drawings show. */
export const sydneyThread: Thread = {
  id: "sydney",
  title: "Sydney viewer refresh",
  branch: publication.branch,
  person: cal,
  time: "40m",
  to: "app/viewer/branch",
};

/** The project's threads, the newest activity first. */
export const threads: readonly Thread[] = [
  heroThread,
  bunThread,
  sydneyThread,
  {
    id: "onboarding",
    title: "Onboarding copy",
    branch: "alex/onboarding-copy",
    person: alex,
    time: "2h",
    to: "app/viewer/branch",
  },
  {
    id: "controls",
    title: "Shared controls",
    branch: "calummoore/firna-controls",
    person: cal,
    time: "1d",
    to: "app/viewer/branch",
  },
];

/** The thread that a branch belongs to. A branch belongs to one at most. */
export function threadOf(branch: string): Thread | undefined {
  return [pricingThread, ...threads].find((thread) => thread.branch === branch);
}

/** A project with more threads than the panel shows, which scroll. */
export const manyThreads: readonly Thread[] = [
  ...threads,
  ...(
    [
      ["Billing page on small screens", "calummoore/billing-small", cal, "1d"],
      ["Retry failed uploads", "alex/retry-uploads", alex, "2d"],
      ["Changelog filters", "alex/changelog-filters", alex, "3d"],
      ["Keyboard focus on cards", "calummoore/card-focus", cal, "4d"],
      ["Invitation email", "calummoore/invitation-email", cal, "5d"],
      ["Docs search", "alex/docs-search", alex, "6d"],
      ["Download page", "calummoore/download-page", cal, "8d"],
      ["Empty states", "alex/empty-states", alex, "12d"],
      ["Avatar colours", "calummoore/avatar-colours", cal, "15d"],
    ] as const
  ).map(([title, branch, person, time]) => ({
    id: branch,
    title,
    branch,
    person,
    time,
    to: "app/viewer/branch",
  })),
];

/** A thread that Alex archived, which only a search lists. */
export const archivedThread: Thread = {
  id: "cookie",
  title: "Cookie notice copy",
  branch: "alex/cookie-notice",
  person: alex,
  time: "3w",
  to: "app/viewer/branch",
};

/** The words of threads, in Mokly's sentence case. */
export const threadCopy = {
  title: "Threads",
  add: "New thread",
  more: (title: string) => "More for " + title,
  resize: "Resize threads",
  working: "Claude is working",
  /** The row's menu. */
  rename: "Rename",
  changeBranch: "Change branch",
  archive: "Archive",
  /** The name of the title's field, in the panel and in the box. */
  field: "Thread title",
  reading: "Loading threads",
  readFailed: "Threads couldn’t load",
  retry: "Try again",
  searchBranches: "Search branches",
  readingBranches: "Reading the branches",
  branchesFailed: "The branches couldn’t load",
  /** A branch that belongs to another thread, in the list of Change branch. */
  taken: (title: string) => "In " + title,
  /** The New thread box. */
  box: {
    message: "Message Claude (optional)",
    from: "from",
    start: (branch: string) => "Start from " + branch,
    startFrom: "Start from",
    create: "Create thread",
    createShort: "Create",
    creating: "Creating…",
    creatingHeard: "Creating the thread",
    failed: "The branch couldn’t be created on GitHub.",
    startGone: "The start branch is no longer on GitHub. Pick another branch.",
    close: "Close",
  },
  /** The Agent tab on the default branch, where no thread stands. */
  onMain: "Work with Claude in a thread",
  /** The command palette. */
  palette: {
    add: "Add from a branch or pull request",
    archived: "Archived",
    main: "Default branch",
  },
} as const;
