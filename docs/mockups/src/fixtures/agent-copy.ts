import { loginCopy } from "./agent-logins";
import type { LoginAgent, LoginScope } from "./agent-logins";
import { billing } from "./product-states";

/**
 * The words of the agents panel and of the New branch dialog, in Mokly's
 * sentence case. The protocol pages state the same words. A word that names
 * the agent takes the agent of the session, Claude or Codex.
 */

/** A count with its noun, such as `1 commit` or `7 tool calls`. */
function counted(count: number, one: string, many: string): string {
  return String(count) + " " + (count === 1 ? one : many);
}

/** The words of the Agent tab. */
export const agentCopy = {
  /** The tab's name in the right panel's strip and the dock. */
  tab: "Agent",
  /** The tab row: its name, its tabs and the controls at its end. */
  row: "Sessions",
  untitled: "Untitled",
  close: (title: string) => "Close " + title,
  newSession: "New session",
  history: "Session history",
  hidden: "Hidden",
  /** The branch line under the tab row. */
  from: "From",
  commits: (count: number) =>
    count === 0 ? "No commits yet" : counted(count, "commit", "commits"),
  openPullRequest: "Open pull request",
  /** What Open pull request reads after a refusal that a new press can pass. */
  openPullRequestAgain: "Try again",
  /**
   * Open pull request's working word while its request runs, and the
   * operation that a screen reader hears.
   */
  openingPullRequest: { label: "Opening…", busy: "Opening the pull request" },
  pullRequest: (number: string) => "Pull request " + number,
  /**
   * The cause above the branch line after the route refuses Open pull
   * request, for the reasons that the panel words itself. A refused sign-in
   * offers its way on as the link at the start of its sentence. The shared
   * catalogue copy of `product-states.ts` words every other reason.
   */
  pullRequestRefused: {
    signIn: {
      link: "Sign in with GitHub",
      after: " again to open the pull request.",
    },
    /**
     * The branch's refusal, which names no agent, because sessions of both
     * agents can share a branch.
     */
    noCommits:
      "This branch has no new commits on GitHub. Ask the agent to push a change.",
    startBranchMissing:
      "The start branch is no longer on GitHub. Restore it to open the pull request.",
  },
  /**
   * A draft tab on an agent branch, and a draft on another branch. Its line
   * names the agent of the draft's model.
   */
  draft: {
    title: "New session",
    detail: (agent: LoginAgent, branch: string) =>
      agent +
      " works on " +
      branch +
      ", in the same sandbox as the other sessions of this branch.",
  },
  startsFrom: (branch: string) => "Starts a new branch from " + branch,
  /** What the pill says of an agent branch's sandbox. */
  states: { live: "Live", starting: "Starting", paused: "Paused" },
  /** The note over the start branch's screens while the sandbox starts. */
  stageNote: (branch: string) =>
    "Screens of " + branch + " until the live screens start",
  /**
   * What the stage's tag row says in place of Live while serve's newest
   * rebuild failed and none waits or runs.
   */
  buildFailed: "Build failed",
  starting: "Starting the sandbox",
  /** The name of a session's log, which a keyboard reader scrolls. */
  log: "Conversation",
  /** The line that folds a turn's work, and the line of a subagent's thread. */
  work: (calls: number, messages: number) =>
    [
      counted(calls, "tool call", "tool calls"),
      ...(messages > 0 ? [counted(messages, "message", "messages")] : []),
    ].join(", "),
  /**
   * What a subagent's thread is: its title when the subagent has no
   * description, and the word that assistive technology hears before one.
   */
  subagent: "Subagent",
  working: "Working",
  /** A changed file's counts in words, which its chip and diff name. */
  changes: (added: number, removed: number) =>
    added + " added, " + removed + " removed",
  /**
   * What a changed file's diff says in place of its lines: the name of its
   * read, a binary file, a text file with no changed line, the answers of
   * the runner that show none, the refusals of a paused or an ended
   * sandbox, and a read that failed, with its retry.
   */
  diff: {
    reading: "Reading the diff",
    binary: "This is a binary file.",
    noLines: "This change has no lines to show.",
    notFound: "This file is no longer on the branch.",
    unavailable: "The sandbox couldn’t read this file.",
    tooLarge: "This diff is too large to show.",
    paused: "The sandbox is paused. The next message resumes it.",
    lost: "This turn’s sandbox has ended, so its diff is no longer available.",
    failed: "The diff couldn’t load",
    retry: "Try again",
  },
  composer: {
    field: (agent: LoginAgent) => "Message " + agent,
    steer: (agent: LoginAgent) => "Steer " + agent + " while it works",
    send: "Send",
    /** What Send reads after a refusal that the same send can pass. */
    retry: "Try again",
    stop: "Stop",
    attach: "Attach files",
    /** What the clip's popover says, because the clip attaches nothing. */
    attachSoon: "Coming soon",
    /**
     * The composer's first choice, Opus at High, which the model menu's face
     * shows. A model is named by its tier alone, because the runner's pin
     * decides which model of the tier runs.
     */
    model: "Opus",
    effort: "High",
    modelName: "Model and effort: Opus, High",
    /**
     * The model menu's two groups: the models, the most able first, then the
     * efforts, from the lowest up.
     */
    menu: {
      model: "Model",
      effort: "Effort",
      models: ["Opus", "Sonnet", "Haiku"],
      efforts: ["Low", "Medium", "High", "Extra high", "Max"],
    },
  },
  stopped: "You stopped this turn.",
  /** The note of a turn that Mokly stopped at the longest time a turn runs. */
  capped: "This turn stopped at the 2-hour limit.",
  /** The note of a turn that Mokly stopped when sandbox time ended. */
  minutesOut: "This turn stopped when the session minutes ran out.",
  /** The note of a turn that Mokly stopped at spent Mokly credits. */
  creditsOut: "This turn stopped when the Mokly credits ran out.",
  /** In the composer's place, for a reader who is not the starter. */
  runs: (starter: string) => starter + " runs this session.",
  failed: {
    title: (agent: LoginAgent) => agent + " couldn’t finish this turn",
    action: "Try again",
  },
  lost: "The sandbox was lost. Edits that were not pushed are lost.",
  /**
   * The notice when no login can run the next turn. Its line says what is
   * spent of Mokly credits, which serve Claude alone, so a Codex session's
   * notice has no line.
   */
  noLogin: {
    /**
     * Claude's notice follows used Mokly credits. Codex never runs on Mokly
     * credits, so its notice states the fact that the member acts on.
     */
    title: (agent: LoginAgent) =>
      agent === "Codex"
        ? "Codex runs on your own login"
        : "Keep going with your own " + agent + " login",
    detail: "Your trial credit is used.",
    action: (agent: LoginAgent) => "Connect " + agent,
  },
  /**
   * The line over the composer when the turn skipped a refused login: the
   * starter's own, or the workspace's. Replace ends the line of the
   * starter's own login only.
   */
  skipped: {
    login: (agent: LoginAgent, scope: LoginScope) =>
      scope === "personal"
        ? "Your " + agent + " login stopped working"
        : "This workspace’s " + agent + " login stopped working",
    action: loginCopy.replace,
  },
  /** A member whose GitHub token Mokly cannot use for a turn. */
  github: {
    title: "Your GitHub sign-in has ended",
    action: "Sign in with GitHub",
  },
  /** A reviewer's tab on a branch that Mokly did not make. */
  noSessions: "No sessions on this branch",
  /**
   * A message that the workspace's limit of running sandboxes refused: the
   * cause above the composer, and the name of the rows of the running
   * branches.
   */
  limit: {
    cause:
      "Two branches are running turns in this workspace. Try again when a turn ends.",
    rows: "Branches running turns",
    from: (branch: string) => "From " + branch,
  },
  /**
   * The Team card of a private project on Free, whose owner's way on is the
   * one Upgrade of every plan line, which writes its own label.
   */
  plan: {
    title: billing.copy.privateSession,
  },
  /**
   * The tab's read of the shown branch: the name of the wait, which the
   * tab's state part takes as its title, and the failed read with its retry.
   */
  reading: "Reading the agent branch",
  readFailed: "The agent branch couldn’t load",
  retry: "Try again",
} as const;

/** The words of the New branch dialog and its Start from list. */
export const newBranchCopy = {
  /** The bar's +, and the dialog's name. */
  title: "New branch",
  control: (branch: string) => "Start from " + branch,
  to: "new branch",
  /**
   * The dialog's message field reads as the composer's of a session of the
   * agent of its model: Claude for the default model.
   */
  field: agentCopy.composer.field,
  create: "Create",
  /**
   * Create's working word while its write runs, and the operation that a
   * screen reader hears.
   */
  creating: "Creating…",
  creatingHeard: "Creating the branch",
  close: "Close",
  startFrom: "Start from",
  search: "Search branches",
  /** The reads of the top row and the Start from list, and a failed one. */
  reading: "Reading the branches",
  readFailed: "The branches couldn’t load",
  retry: "Try again",
} as const;
