import type { ApiError } from "../../api/errors";
import type { AgentBranch } from "../../data/agent-branches";
import type { AgentFollowState } from "../../data/agent-follow-state";
import type { AgentSession } from "../../data/agent-sessions";
import type { Resource } from "../../data/use-resource";
import type { AgentAccess } from "../agent-access";

import type { LoginRequired } from "./no-login";
import { sendRefusal } from "./refusals";
import { closeChangesRow, currentTab, draftKey, rowTabs } from "./row-tabs";
import type { RowTab, TabChoice } from "./row-tabs";

/**
 * The rules of the Agent tab: what the body shows and what stands under the
 * log, over the row's rules of `row-tabs.ts`. They read the access rule, the
 * followed branch, the reader's choice and the refusals of the sends, and
 * they hold no state of their own.
 */

/** The access of a reader who has the tab: everything but hidden or probing. */
export type TabAccess = Exclude<AgentAccess, { kind: "hidden" | "probing" }>;

/** The spent fact of the project read, which a spent refusal writes into. */
export interface Spent {
  plan: "free" | "team";
  resetsAt: string;
  minutes: number;
}

/**
 * A send that the API refused, which the tab answers in its own way. A
 * message that no login can run keeps the refusal's facts of what is spent,
 * or nothing when this build cannot read them.
 */
export type SendRefusal =
  | { kind: "spent"; spent: Spent }
  | { kind: "paused" }
  | {
      kind: "limit";
      error: ApiError;
      branches: readonly { branch: AgentBranch; session: AgentSession }[];
    }
  | { kind: "no-login"; data: LoginRequired | undefined };

/** Where the composer would stand: a session's tab, or a draft. */
export type FootPlace =
  | { kind: "session"; session: AgentSession }
  | { kind: "draft" }
  /** A branch with no sessions, on which the first message starts Claude. */
  | { kind: "branch-draft"; branch: string };

/**
 * What stands under the log. `runs` is another member's session, with the
 * sign-in notice over its line while Mokly cannot use the reader's token. The
 * notices take the composer's place. `composer` is the composer with the
 * lines over it, and
 * the refusal at the workspace's limit around it. A pause of agent messages is
 * no part of it: the composer reads that fact itself.
 */
export type AgentFoot =
  | { kind: "none" }
  | { kind: "runs"; starter: string; signIn: boolean }
  | { kind: "sign-in" }
  | { kind: "spent"; spent: Spent; owner: boolean }
  | { kind: "no-login"; data: LoginRequired | undefined; owner: boolean }
  | {
      kind: "composer";
      limit: Extract<SendRefusal, { kind: "limit" }> | undefined;
    };

/**
 * The foot for a place. Only a session's starter has its composer. The spent
 * notice comes before the sign-in notice, because a sign-in still starts no
 * turn (call 2711), and both come before the no-login notice. The spent fact
 * comes only from the access rule's project read, so a later read that finds
 * time again brings the composer back.
 */
export function agentFoot(input: {
  access: TabAccess;
  readerId: string;
  place: FootPlace;
  refusal: SendRefusal | undefined;
}): AgentFoot {
  const { access, place } = input;
  const refusal = input.refusal;
  if (access.kind !== "can-start") {
    return place.kind === "session"
      ? { kind: "runs", starter: place.session.starter.name, signIn: false }
      : { kind: "none" };
  }
  if (place.kind === "session" && place.session.starter.id !== input.readerId) {
    return {
      kind: "runs",
      starter: place.session.starter.name,
      signIn: access.signInRequired,
    };
  }
  const spent = access.spent;
  if (spent) return { kind: "spent", spent, owner: access.owner };
  if (access.signInRequired) return { kind: "sign-in" };
  if (refusal?.kind === "no-login")
    return { kind: "no-login", data: refusal.data, owner: access.owner };
  return {
    kind: "composer",
    limit: refusal?.kind === "limit" ? refusal : undefined,
  };
}

/**
 * The lines over the composer, from the top: the line of paused agent
 * messages, the line of a skipped login, then the credit line, nearest the
 * composer.
 */
export function composerLines<Line>(lines: {
  paused?: Line | undefined;
  skipped: Line | undefined;
  credit: Line | undefined;
}): Line[] {
  return [lines.paused, lines.skipped, lines.credit].filter(
    (line): line is Line => line !== undefined,
  );
}

/**
 * The height of the tab's sheet on a phone (call 2713): expanded while a
 * notice or a refusal takes the place of the reader's own composer or stands
 * around it, compact for every line and for the reader of another member's
 * session.
 */
export function sheetHeight(foot: AgentFoot): "compact" | "expanded" {
  switch (foot.kind) {
    case "sign-in":
    case "spent":
    case "no-login":
      return "expanded";
    case "composer":
      return foot.limit ? "expanded" : "compact";
    default:
      return "compact";
  }
}

/** The key of a place, which the refusal of its last send belongs to. */
export function placeKey(place: FootPlace): string {
  if (place.kind === "session") return place.session.id;
  if (place.kind === "draft") return draftKey;
  return "branch:" + place.branch;
}

/**
 * Why Mokly did not take the last message of a place, by the key of the place.
 * Each stands until the next send of its place.
 */
export type Refusals = Readonly<Record<string, ApiError>>;

/** What the tab's body shows. */
export type AgentView =
  | { kind: "wait" }
  | { kind: "error"; error: ApiError; read: "workspace" | "branch" | "listed" }
  | { kind: "team-card"; owner: boolean }
  | { kind: "no-sessions" }
  /** A stage of no thread, such as the default branch's. */
  | { kind: "new-thread" }
  | { kind: "branch-draft"; branch: string; foot: AgentFoot }
  | {
      kind: "agent-branch";
      branch: AgentBranch;
      tabs: readonly RowTab[];
      current: RowTab | undefined;
      /** Whether the shown tab draws its ×: only when its close changes the row. */
      closable: boolean;
      foot: AgentFoot;
    };

/** The branch of the repository whose sessions the tab shows. */
export type TabBranch =
  /** A read decides which branch the viewer shows. */
  | { kind: "reading" }
  /** The viewer shows none, such as for the pull request of a fork. */
  | { kind: "none" }
  | {
      kind: "branch";
      name: string;
      /** Whether it is the project's default branch, which has no thread. */
      isDefault: boolean;
      /** Whether Claude can work on it, which decides a branch with no sessions. */
      listed: Resource<boolean>;
    };

/**
 * The tab's view: the access rule's own states first, then the followed
 * branch. A branch with no sessions is a draft for a reader who can start,
 * whose first message starts Claude on that branch. Where no such branch
 * shows, that reader gets the way to a new thread. A reviewer reads "No
 * sessions on this branch" at both.
 */
export function agentView(input: {
  access: TabAccess;
  shown: TabBranch;
  follow: AgentFollowState | undefined;
  readerId: string;
  choice: TabChoice;
  refusals: Refusals;
}): AgentView {
  const { access, follow, shown } = input;
  if (access.kind === "loading") return { kind: "wait" };
  if (access.kind === "workspace-error")
    return { kind: "error", error: access.error, read: "workspace" };
  if (access.kind === "team-required")
    return { kind: "team-card", owner: access.owner };
  const canStart = access.kind === "can-start";
  const outside: AgentView = { kind: canStart ? "new-thread" : "no-sessions" };
  if (shown.kind === "none") return outside;
  if (shown.kind === "reading" || !follow) return { kind: "wait" };
  const branch = follow.branch;
  if (branch.status === "loading") return { kind: "wait" };
  if (branch.status === "error")
    return { kind: "error", error: branch.error, read: "branch" };
  const foot = (place: FootPlace) => {
    const error = input.refusals[placeKey(place)];
    return agentFoot({
      access,
      readerId: input.readerId,
      place,
      refusal: error && sendRefusal(error),
    });
  };
  if (branch.value === null) {
    const { name, listed } = shown;
    if (!canStart || shown.isDefault) return outside;
    if (listed.status === "loading") return { kind: "wait" };
    if (listed.status === "error")
      return { kind: "error", error: listed.error, read: "listed" };
    return listed.value
      ? {
          kind: "branch-draft",
          branch: name,
          foot: foot({ kind: "branch-draft", branch: name }),
        }
      : outside;
  }
  const sessions = follow.sessions;
  if (sessions.status === "loading") return { kind: "wait" };
  if (sessions.status === "error")
    return { kind: "error", error: sessions.error, read: "branch" };
  const tabs = rowTabs(sessions.value, input.choice, canStart);
  const current = currentTab(tabs, input.choice.selected);
  return {
    kind: "agent-branch",
    branch: branch.value,
    tabs,
    current,
    closable:
      current !== undefined &&
      closeChangesRow({
        sessions: sessions.value,
        choice: input.choice,
        canStart,
        shown: current,
      }),
    foot:
      current === undefined
        ? { kind: "none" }
        : foot(
            "session" in current
              ? { kind: "session", session: current.session }
              : { kind: "draft" },
          ),
  };
}
