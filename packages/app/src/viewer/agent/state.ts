import type { ApiError } from "../../api/errors";
import type { AgentBranch } from "../../data/agent-branches";
import type { AgentFollowState } from "../../data/agent-follow-state";
import type { AgentSession } from "../../data/agent-sessions";
import type { Resource } from "../../data/use-resource";
import type { AgentAccess } from "../agent-access";
import type { StartFrom } from "../panels/use-start-from";

import type { LoginRequired } from "./no-login";
import { closeChangesRow, currentTab, draftKey, rowTabs } from "./row-tabs";
import type { RowTab, TabChoice } from "./row-tabs";

/**
 * The rules of the Agent tab: what the body shows and what stands under the
 * log, over the row's rules of `row-tabs.ts`. They read the access rule, the
 * followed branch, the reader's choice and the last refusal of a send, and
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
  | {
      kind: "branch-draft";
      branch: string;
      /** Whether the first message adopts `branch`, rather than starting from it. */
      adopt?: boolean;
    };

/**
 * What stands under the log. `runs` is another member's session, with the
 * sign-in notice over its line while Mokly cannot use the reader's token. The
 * notices take the composer's place. `composer` is the composer with the
 * lines over it, the line of a draft on a branch that Mokly did not make, and
 * the refusal at the workspace's limit around it. `paused` is the line that
 * says that agent messages are paused: `held` while the configuration answer
 * says so, which turns Send off, and not held after a send that the API
 * refused as paused before the page read the answer again.
 */
export type AgentFoot =
  | { kind: "none" }
  | { kind: "runs"; starter: string; signIn: boolean }
  | { kind: "sign-in" }
  | { kind: "spent"; spent: Spent; owner: boolean }
  | { kind: "no-login"; data: LoginRequired | undefined; owner: boolean }
  | {
      kind: "composer";
      startsFrom: string | undefined;
      limit: Extract<SendRefusal, { kind: "limit" }> | undefined;
      paused?: { held: boolean };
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
  /** Whether the configuration answer says that agent messages are paused. */
  paused?: boolean;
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
    startsFrom:
      place.kind === "branch-draft" && !place.adopt ? place.branch : undefined,
    limit: refusal?.kind === "limit" ? refusal : undefined,
    ...(input.paused === true || refusal?.kind === "paused"
      ? { paused: { held: input.paused === true } }
      : {}),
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

/** The key of a place, which a send's refusal belongs to. */
export function placeKey(place: FootPlace): string {
  if (place.kind === "session") return place.session.id;
  if (place.kind === "draft") return draftKey;
  return "branch:" + place.branch;
}

/** A refusal of the last send, with the key of the place that sent it. */
export interface PlacedRefusal {
  key: string;
  refusal: SendRefusal;
}

/** What the tab's body shows. */
export type AgentView =
  | { kind: "wait" }
  | { kind: "error"; error: ApiError; read: "workspace" | "branch" | "start" }
  | { kind: "team-card"; owner: boolean }
  | { kind: "no-sessions" }
  | {
      kind: "branch-draft";
      /** The branch that the draft starts from or adopts, or "" when none is known. */
      start: string;
      /** Whether the first message adopts `start`: a shown branch that is not the default. */
      adopt: boolean;
      foot: AgentFoot;
    }
  | {
      kind: "agent-branch";
      branch: AgentBranch;
      tabs: readonly RowTab[];
      current: RowTab | undefined;
      /** Whether the shown tab draws its ×: only when its close changes the row. */
      closable: boolean;
      foot: AgentFoot;
    };

/**
 * The tab's view: the access rule's own states first, then the followed
 * branch. A branch with no agent branch is a draft for a reader who can
 * start, once the start branch is known, and "No sessions on this branch"
 * for a reviewer. The draft adopts a shown branch other than the default
 * branch, and starts a new branch from the default branch.
 */
export function agentView(input: {
  access: TabAccess;
  follow: AgentFollowState | undefined;
  /** Where the draft on a branch that Mokly did not make starts. */
  start: Resource<StartFrom>;
  readerId: string;
  choice: TabChoice;
  refusal: PlacedRefusal | undefined;
  /** Whether the configuration answer says that agent messages are paused. */
  paused: boolean;
}): AgentView {
  const { access, follow } = input;
  if (access.kind === "loading" || !follow) return { kind: "wait" };
  if (access.kind === "workspace-error")
    return { kind: "error", error: access.error, read: "workspace" };
  if (access.kind === "team-required")
    return { kind: "team-card", owner: access.owner };
  const branch = follow.branch;
  if (branch.status === "loading") return { kind: "wait" };
  if (branch.status === "error")
    return { kind: "error", error: branch.error, read: "branch" };
  const foot = (place: FootPlace) =>
    agentFoot({
      access,
      readerId: input.readerId,
      place,
      paused: input.paused,
      refusal:
        input.refusal?.key === placeKey(place)
          ? input.refusal.refusal
          : undefined,
    });
  if (branch.value === null) {
    if (access.kind !== "can-start") return { kind: "no-sessions" };
    const start = input.start;
    if (start.status === "loading") return { kind: "wait" };
    if (start.status === "error")
      return { kind: "error", error: start.error, read: "start" };
    const { shown, defaultBranch } = start.value;
    const from = shown ?? defaultBranch ?? "";
    const adopt = shown !== undefined && shown !== defaultBranch;
    return {
      kind: "branch-draft",
      start: from,
      adopt,
      foot: foot({ kind: "branch-draft", branch: from, adopt }),
    };
  }
  const sessions = follow.sessions;
  if (sessions.status === "loading") return { kind: "wait" };
  if (sessions.status === "error")
    return { kind: "error", error: sessions.error, read: "branch" };
  const canStart = access.kind === "can-start";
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
