import type { AgentBranch } from "../../data/agent-branches";
import type {
  AgentSession,
  AgentSessionEvent,
} from "../../data/agent-sessions";

/**
 * The shapes of a turn that `agent-sessions-turns.md` and
 * `agent-sessions-routes.md` document: the event kinds of a turn, a
 * session's `activity` and a branch's `commits`. The API does not send them
 * yet, and the generated types do not have them, so these types wait for the
 * generated ones of the turns milestone, which replace them. Each reader takes
 * the value as data from outside the program: a kind or a field that the API
 * does not send reads as nothing, so it does not show.
 */

export type TurnModel = "opus" | "sonnet" | "haiku";
export type TurnEffort = "low" | "medium" | "high" | "xhigh" | "max";
export type ToolKind =
  "read" | "search" | "create" | "edit" | "run" | "computer" | "other";
export type ToolState = "running" | "done" | "stopped" | "failed";
export type TurnStopCause =
  "member" | "time-limit" | "minutes" | "credits" | "sandbox";
export type SessionActivity = "idle" | "waiting" | "running" | "stopping";

/** One file that a turn changed. */
export interface ChangedFile {
  path: string;
  previousPath: string | null;
  added: number;
  removed: number;
}

/** One event of a turn, with the fields that the panel shows. */
export type TurnEvent =
  | { kind: "turn"; sequence: number; createdAt: string; turnId: string }
  | {
      kind: "text" | "reply";
      sequence: number;
      turnId: string;
      thread: string | null;
      messageId: string;
      text: string;
    }
  | {
      kind: "tool";
      sequence: number;
      turnId: string;
      thread: string | null;
      tool: {
        id: string;
        name: string;
        kind: ToolKind;
        target: string;
        state: ToolState;
      };
    }
  | {
      kind: "turn-end";
      sequence: number;
      turnId: string;
      thread: string | null;
      state: "finished" | "stopped" | "failed";
      cause: TurnStopCause | null;
      durationMs: number;
      files: readonly ChangedFile[];
    };

/** A field of a value from outside the program, as unknown data. */
function field(value: unknown, name: string): unknown {
  if (typeof value !== "object" || value === null) return undefined;
  const descriptor: PropertyDescriptor | undefined =
    Object.getOwnPropertyDescriptor(value, name);
  const held: unknown = descriptor?.value;
  return held;
}

function text(value: unknown, name: string): string | undefined {
  const held = field(value, name);
  return typeof held === "string" ? held : undefined;
}

function count(value: unknown, name: string): number | undefined {
  const held = field(value, name);
  return typeof held === "number" && Number.isSafeInteger(held) && held >= 0
    ? held
    : undefined;
}

function oneOf<T extends string>(
  values: readonly T[],
  held: unknown,
): T | undefined {
  return values.find((value) => value === held);
}

/** A thread: null for the session's own, else the child thread's name. */
function thread(value: unknown): string | null | undefined {
  const held = field(value, "thread");
  return held === null ? null : typeof held === "string" ? held : undefined;
}

const toolKinds: readonly ToolKind[] = [
  "read",
  "search",
  "create",
  "edit",
  "run",
  "computer",
  "other",
];
const toolStates: readonly ToolState[] = [
  "running",
  "done",
  "stopped",
  "failed",
];
const stopCauses: readonly TurnStopCause[] = [
  "member",
  "time-limit",
  "minutes",
  "credits",
  "sandbox",
];
const activities: readonly SessionActivity[] = [
  "idle",
  "waiting",
  "running",
  "stopping",
];

function changedFile(value: unknown): ChangedFile | undefined {
  const path = text(value, "path");
  const added = count(value, "added");
  const removed = count(value, "removed");
  if (path === undefined || added === undefined || removed === undefined)
    return undefined;
  return {
    path,
    previousPath: text(value, "previousPath") ?? null,
    added,
    removed,
  };
}

function changedFiles(value: unknown): ChangedFile[] {
  const held = field(value, "files");
  if (!Array.isArray(held)) return [];
  return held.flatMap((file: unknown) => changedFile(file) ?? []);
}

function toolOf(
  value: unknown,
): Extract<TurnEvent, { kind: "tool" }>["tool"] | undefined {
  const tool = field(value, "tool");
  const id = text(tool, "id");
  const name = text(tool, "name");
  const kind = oneOf(toolKinds, field(tool, "kind"));
  const state = oneOf(toolStates, field(tool, "state"));
  if (id === undefined || name === undefined || !kind || !state)
    return undefined;
  return { id, name, kind, target: text(tool, "target") ?? "", state };
}

/**
 * The turn event that one stored event is, or nothing for the kinds that
 * today's API sends, a kind that this build does not know, or an event that
 * lacks a field that the panel needs.
 */
export function readTurnEvent(event: AgentSessionEvent): TurnEvent | undefined {
  const kind: unknown = field(event, "kind");
  const sequence = event.sequence;
  const turnId = text(event, "turnId");
  if (turnId === undefined) return undefined;
  if (kind === "turn")
    return { kind, sequence, createdAt: event.createdAt, turnId };
  const from = thread(event);
  if (from === undefined) return undefined;
  if (kind === "text" || kind === "reply") {
    const messageId = text(event, "messageId");
    const said = text(event, "text");
    if (messageId === undefined || said === undefined) return undefined;
    return { kind, sequence, turnId, thread: from, messageId, text: said };
  }
  if (kind === "tool") {
    const tool = toolOf(event);
    return tool && { kind, sequence, turnId, thread: from, tool };
  }
  if (kind === "turn-end") {
    const state = oneOf(
      ["finished", "stopped", "failed"] as const,
      field(event, "state"),
    );
    if (!state) return undefined;
    return {
      kind,
      sequence,
      turnId,
      thread: from,
      state,
      cause: oneOf(stopCauses, field(event, "cause")) ?? null,
      durationMs: count(event, "durationMs") ?? 0,
      files: changedFiles(event),
    };
  }
  return undefined;
}

/** The session's activity, or nothing while the API does not send it. */
export function sessionActivity(
  session: AgentSession,
): SessionActivity | undefined {
  return oneOf(activities, field(session, "activity"));
}

/** The branch's commit count, or nothing while the API does not send it. */
export function branchCommits(branch: AgentBranch): number | undefined {
  return count(branch, "commits");
}
