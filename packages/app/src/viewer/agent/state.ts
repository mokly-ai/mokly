import type { ApiError } from "../../api/errors";
import type { AgentBranch } from "../../data/agent-branches";
import type { AgentFollowState } from "../../data/agent-follow-state";
import type { AgentSession } from "../../data/agent-sessions";
import type { Resource } from "../../data/use-resource";
import type { AgentAccess } from "../agent-access";
import type { StartFrom } from "../panels/use-start-from";

/**
 * The rules of the Agent tab: which tabs the row holds and which one shows,
 * what the body shows, and what stands under the log. They read the access
 * rule, the followed branch, the reader's choice and the last refusal of a
 * send, and they hold no state of their own.
 */

/** The key of the draft tab of the row's +. */
export const draftKey = "draft";

/** One tab of the row: a session's, or the draft's. */
export type RowTab =
  { key: string; session: AgentSession } | { key: typeof draftKey };

/** The access of a reader who has the tab: everything but hidden or probing. */
export type TabAccess = Exclude<AgentAccess, { kind: "hidden" | "probing" }>;

/** What the reader has asked for in the tab. */
export interface TabChoice {
  /** The tab that the reader chose, or nothing for the rule's choice. */
  selected: string | undefined;
  /** Whether the reader opened the draft tab of the row's +. */
  draft: boolean;
}

/**
 * The tabs of the row: one for each session that the reader has not hidden,
 * oldest first, then the draft. A reader who can start gets the draft also
 * when every session is hidden, so the tab always holds a way to start.
 */
export function rowTabs(
  sessions: readonly AgentSession[],
  choice: TabChoice,
  canStart: boolean,
): RowTab[] {
  const shown: RowTab[] = sessions
    .filter((session) => !session.hidden)
    .reverse()
    .map((session) => ({ key: session.id, session }));
  const draft = canStart && (choice.draft || shown.length === 0);
  return draft ? [...shown, { key: draftKey }] : shown;
}

/**
 * The tab that shows: the reader's choice while the row holds it, else the
 * newest session's tab, else the draft.
 */
export function currentTab(
  tabs: readonly RowTab[],
  selected: string | undefined,
): RowTab | undefined {
  const chosen = tabs.find((tab) => tab.key === selected);
  if (chosen) return chosen;
  const sessions = tabs.filter((tab) => "session" in tab);
  return sessions.at(-1) ?? tabs.at(-1);
}

/** The spent fact of the project read, which a spent refusal writes into. */
export interface Spent {
  plan: "free" | "team";
  resetsAt: string;
  minutes: number;
}

/** A send that the API refused, which the tab answers in its own way. */
export type SendRefusal =
  | { kind: "spent"; spent: Spent }
  | {
      kind: "limit";
      error: ApiError;
      branches: readonly { branch: AgentBranch; session: AgentSession }[];
    }
  | { kind: "no-login" };

/** Where the composer would stand: a session's tab, or a draft. */
export type FootPlace =
  | { kind: "session"; session: AgentSession }
  | { kind: "draft" }
  | { kind: "branch-draft"; branch: string };

/**
 * What stands under the log. `runs` is another member's session, with the
 * sign-in notice over its line while Mokly cannot use the reader's token. The
 * notices take the composer's place. `composer` is the composer with the
 * lines over it, the line of a draft on a branch that Mokly did not make, and
 * the refusal at the workspace's limit around it.
 */
export type AgentFoot =
  | { kind: "none" }
  | { kind: "runs"; starter: string; signIn: boolean }
  | { kind: "sign-in" }
  | { kind: "spent"; spent: Spent; owner: boolean }
  | { kind: "no-login" }
  | {
      kind: "composer";
      startsFrom: string | undefined;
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
  if (refusal?.kind === "no-login") return { kind: "no-login" };
  return {
    kind: "composer",
    startsFrom: place.kind === "branch-draft" ? place.branch : undefined,
    limit: refusal?.kind === "limit" ? refusal : undefined,
  };
}

/**
 * The lines over the composer, from the top: the line of a skipped login,
 * then the credit line, nearest the composer.
 */
export function composerLines<Line>(lines: {
  skipped: Line | undefined;
  credit: Line | undefined;
}): Line[] {
  return [lines.skipped, lines.credit].filter(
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
      /** The branch that the draft starts from, or "" when none is known. */
      start: string;
      foot: AgentFoot;
    }
  | {
      kind: "agent-branch";
      branch: AgentBranch;
      tabs: readonly RowTab[];
      current: RowTab | undefined;
      foot: AgentFoot;
    };

/**
 * The tab's view: the access rule's own states first, then the followed
 * branch. A branch that Mokly did not make is a draft for a reader who can
 * start, once the start branch is known, and "No sessions on this branch"
 * for a reviewer.
 */
export function agentView(input: {
  access: TabAccess;
  follow: AgentFollowState | undefined;
  /** Where the draft on a branch that Mokly did not make starts. */
  start: Resource<StartFrom>;
  readerId: string;
  choice: TabChoice;
  refusal: PlacedRefusal | undefined;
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
    const from = start.value.shown ?? start.value.defaultBranch ?? "";
    return {
      kind: "branch-draft",
      start: from,
      foot: foot({ kind: "branch-draft", branch: from }),
    };
  }
  const sessions = follow.sessions;
  if (sessions.status === "loading") return { kind: "wait" };
  if (sessions.status === "error")
    return { kind: "error", error: sessions.error, read: "branch" };
  const tabs = rowTabs(
    sessions.value,
    input.choice,
    access.kind === "can-start",
  );
  const current = currentTab(tabs, input.choice.selected);
  return {
    kind: "agent-branch",
    branch: branch.value,
    tabs,
    current,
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
