import type { components } from "../../api/generated/schema";
import type { AgentEffort, AgentModel } from "../../data/agent-sessions";

import type { DiffNote } from "./diff-state";

/**
 * The words of the Agent tab, as `viewer-chrome-agent.md`, the agent session
 * pages and `agent-usage-notices.md` give them. The catalogue's drawings
 * draw the same words from `docs/mockups/src/fixtures/agent-copy.ts`, and the
 * label comparison reads them here, so each one is a whole literal.
 */

/** A count with its noun, such as `1 commit` or `7 tool calls`. */
function counted(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** The agent of every session, whose name the log and the composer say. */
export const agentName = "Claude";

/** The words of the tab, its head and its log. */
export const agentCopy = {
  /** The tab's name in the right panel's strip and the dock. */
  tab: "Agent",
  /** The tab row's name, its draft's title and the controls at its end. */
  row: "Sessions",
  untitled: "Untitled",
  close: (title: string) => `Close ${title}`,
  newSession: "New session",
  history: "Session history",
  hidden: "Hidden",
  /** What a screen reader hears while the tab row's write runs. */
  hidingHeard: "Closing the tab",
  showingHeard: "Showing the tab",
  /** The log's region. */
  log: "Conversation",
  /** Who sent a message, as assistive technology hears it before it. */
  you: "You",
  /** The branch line under the tab row. */
  from: "From",
  commits: (count: number) =>
    count === 0 ? "No commits yet" : counted(count, "commit", "commits"),
  openPullRequest: "Open pull request",
  openingPullRequest: "Opening…",
  openingPullRequestHeard: "Opening the pull request",
  pullRequest: (number: number) => `Pull request #${number}`,
  /** The causes above the branch line that the panel words itself. */
  pullRequestRefused: {
    signInLink: "Sign in with GitHub",
    signInAfter: " again to open the pull request.",
    noCommits:
      "This branch has no new commits on GitHub. Ask Claude to push a change.",
    startBranchMissing:
      "The start branch is no longer on GitHub. Restore it to open the pull request.",
  },
  /** A draft tab on an agent branch. */
  draft: {
    title: "New session",
    detail: (branch: string) =>
      `Claude works on ${branch}, in the same sandbox as the other sessions of this branch.`,
  },
  /** The line over the composer of a draft on a branch that Mokly did not make. */
  startsFrom: (branch: string) => `Starts a new branch from ${branch}`,
  /** The note over the start branch's screens while the sandbox starts. */
  stageNote: (branch: string) =>
    `Screens of ${branch} until the live screens start`,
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
  /**
   * A changed file's chip's name: the file's name with its counts in words,
   * or the name alone for a file with no added and no removed line, whose
   * chip shows no counts.
   */
  changes: (name: string, added: number, removed: number) =>
    added === 0 && removed === 0
      ? name
      : `${name}, ${added} added, ${removed} removed`,
  /**
   * What a changed file's diff says: the counts of its lines in words, the
   * quiet line in place of its lines for each answer that shows none, and a
   * read that failed, with its retry.
   */
  diff: {
    counts: (added: number, removed: number) =>
      `${added} added, ${removed} removed`,
    notes: {
      binary: "This is a binary file.",
      "no-lines": "This change has no lines to show.",
      "file-not-found": "This file is no longer on the branch.",
      "file-unavailable": "The sandbox couldn’t read this file.",
      "file-too-large": "This diff is too large to show.",
      "agent-sandbox-paused":
        "The sandbox is paused. The next message resumes it.",
      "agent-sandbox-lost":
        "This turn’s sandbox has ended, so its diff is no longer available.",
    } satisfies Record<DiffNote, string>,
    failed: "The diff couldn’t load",
    retry: "Try again",
  },
  failed: {
    title: "Claude couldn’t finish this turn",
    action: "Try again",
    working: "Sending…",
    heard: "Sending the message again",
  },
  /** In the composer's place, for a reader who is not the starter. */
  runs: (starter: string) => `${starter} runs this session.`,
  /** A reviewer's tab on a branch that Mokly did not make. */
  noSessions: "No sessions on this branch",
} as const;

/** The words of the composer. */
export const composerCopy = {
  field: "Message Claude",
  steer: "Steer Claude while it works",
  send: "Send",
  sending: "Sending…",
  sendingHeard: "Sending the message",
  retry: "Try again",
  stop: "Stop",
  stopping: "Stopping…",
  stoppingHeard: "Stopping the turn",
  attach: "Attach files",
  /** The model menu's name, from the model and the effort it shows. */
  model: (model: string, effort: string) =>
    `Model and effort: ${model}, ${effort}`,
  /** The model menu's two groups. */
  modelGroup: "Model",
  effortGroup: "Effort",
  /**
   * What the model menu calls each model and each effort that it offers. A
   * model is named by its tier alone, because the runner's pin decides which
   * model of the tier runs.
   */
  models: {
    opus: "Opus",
    sonnet: "Sonnet",
    haiku: "Haiku",
  } satisfies Record<AgentModel, string>,
  efforts: {
    low: "Low",
    medium: "Medium",
    high: "High",
    xhigh: "Extra high",
    max: "Max",
  } satisfies Record<AgentEffort, string>,
} as const;

/** The words of a message's files, as `agent-sessions-attachments.md` gives them. */
export const attachmentCopy = {
  /** The name of the row of chips over the field and under a message. */
  list: "Attachments",
  remove: (name: string) => "Remove " + name,
  retry: (name: string) => "Upload " + name + " again",
  /** The name of the ring of an upload. */
  uploading: "Uploading",
  failed: "Upload failed",
  tooLarge: "Larger than 64 MB",
  /** What covers the composer while the reader drags files over it. */
  drop: "Drop files to attach",
} as const;

/** The words of a message's context chip, as `agent-sessions-context.md` gives them. */
export const contextCopy = {
  /** The place of a selected part: its screen. */
  in: (screen: string) => "in " + screen,
  /** The place of a screen alone: its frame and its scheme. */
  frame: (frame: string, scheme: string) => `${frame} · ${scheme}`,
  /** Each frame by its viewport. A reading frame has none. */
  frames: { desktop: "Desktop", mobile: "Mobile", reading: "Reading" },
  schemes: { light: "Light", dark: "Dark" },
} as const;

/** The words of the notices and the lines under the log. */
export const noticeCopy = {
  signIn: {
    title: "Your GitHub sign-in has ended",
    action: "Sign in with GitHub",
  },
  signingIn: "Opening GitHub…",
  signingInHeard: "Opening GitHub",
  noLogin: {
    title: "Keep going with your own Claude login",
    action: "Connect Claude",
    trial: "Your trial credit is used.",
    limit: (date: string) =>
      `This workspace is at its overage limit until ${date}.`,
  },
  spent: {
    title: (date: string) => `Sessions resume on ${date}`,
    free: (minutes: string, month: string) =>
      `This workspace used its ${minutes} session minutes for ${month}.`,
    team: (minutes: string) =>
      `This workspace used its ${minutes} session minutes.`,
    upgrade: "Upgrade to Team",
    openBilling: "Open billing",
    askOwnerFree: "Ask an owner to upgrade to Team.",
    askOwnerTeam: "Ask an owner to raise the overage limit.",
  },
  /** The line over the composer while the operator pauses agent messages. */
  paused: "Agent messages are paused for now",
  skipped: {
    personal: "Your Claude login stopped working",
    workspace: "This workspace’s Claude login stopped working",
    action: "Replace",
  },
  /** The credit line over the starter's composer while turns run on Mokly credits. */
  credit: {
    pool: (left: string, date: string) =>
      `On Mokly credits · ${left} left until ${date}`,
    low: (left: string, date: string) =>
      `Mokly credits are low · ${left} left until ${date}`,
    overage: (spent: string, limit: string) =>
      `On overage · ${spent} of your ${limit} limit`,
    usedUp: (date: string) => `Mokly credits are used up until ${date}`,
    trial: (left: string) => `On your trial credit · ${left} left`,
  },
  limit: {
    cause:
      "Two branches are running turns in this workspace. Try again when a turn ends.",
    rows: "Branches running turns",
    from: (branch: string) => `From ${branch}`,
  },
  /**
   * The Team card of a private project on Free, whose owner's way on is the
   * one Upgrade of every plan line, which writes its own label.
   */
  plan: {
    title: "Agent sessions on private projects are on Team",
    askOwner: "Ask an owner to upgrade to Team.",
  },
  /** The tab's wait and its failed read. */
  reading: "Reading the agent branch",
  readFailed: "The agent branch couldn’t load",
  retry: "Try again",
} as const;

/**
 * The line of each end of a branch's sandbox in the log, by its cause, as
 * `agent-sessions-sandbox-ends.md` gives them.
 */
export const sandboxLines = {
  lost: "The sandbox was lost. Edits that were not pushed are lost.",
  idle: "The sandbox was removed after 14 days without use. Edits that were not pushed are lost.",
  "branch-merged":
    "The branch was merged, so its sandbox was removed. Edits that were not pushed are lost.",
  "branch-deleted":
    "The branch was deleted on GitHub, so its sandbox was removed. Edits that were not pushed are lost.",
  "start-branch-missing":
    "The start branch is no longer on GitHub. Restore it, then send a message.",
  "clone-failed":
    "The sandbox couldn’t clone the branch. Send a message to try again.",
  "start-failed": "The sandbox didn’t start. Send a message to try again.",
  "no-repository":
    "This project has no GitHub repository. Connect one, then send a message.",
  "repository-not-selected":
    "The Mokly app can no longer read this repository. Allow it on GitHub, then send a message.",
  "installation-missing":
    "The Mokly app isn’t installed for this repository. Install it, then send a message.",
  "installation-suspended":
    "This repository’s GitHub account is suspended. Resume it on GitHub, then send a message.",
  "installation-disconnected":
    "This repository’s GitHub account isn’t connected to Mokly. Connect it, then send a message.",
  "installation-elsewhere":
    "This repository’s GitHub account is connected to another workspace. Connect it here, then send a message.",
} as const satisfies Record<components["schemas"]["AgentSandboxCause"], string>;

/** The line of each stop cause of a turn, as `agent-sessions-turns.md` gives them. */
export const stopLines = {
  member: "You stopped this turn.",
  "time-limit": "This turn stopped at the 2-hour limit.",
  minutes: "This turn stopped when the session minutes ran out.",
  credits: "This turn stopped when the Mokly credits ran out.",
} as const;
