import type { AgentSessionEvent } from "../../data/agent-sessions";

import { readTurnEvent } from "./turn-shapes";
import type {
  ChangedFile,
  ToolKind,
  ToolState,
  TurnEvent,
  TurnStopCause,
} from "./turn-shapes";

/** One step of a turn's work: a tool call, or a message between the calls. */
export type TurnStep =
  | {
      kind: "call";
      id: string;
      tool: ToolKind;
      name: string;
      target: string;
      state: ToolState;
    }
  | { kind: "message"; id: string; text: string };

/** How a turn ended, from its `turn-end` event. */
export interface TurnEnd {
  state: "finished" | "stopped" | "failed";
  cause: TurnStopCause | null;
  durationMs: number;
  files: readonly ChangedFile[];
}

/** One turn as the log draws it. */
export interface TurnView {
  turnId: string;
  /** The member's message before the turn, which Try again sends again. */
  prompt: string | undefined;
  /** When the turn started, for the time of a running turn. */
  startedAt: string | undefined;
  /** What Claude said before its first step, drawn above the work. */
  lead: readonly string[];
  /** The steps that the work folds, in order. */
  steps: readonly TurnStep[];
  /** The reply under the work: the last message of an ended turn, or the one that streams. */
  reply: string | undefined;
  end: TurnEnd | undefined;
}

/** One entry of the log, in the order that the events give. */
export type LogEntry =
  | { kind: "prompt"; key: string; who: "you" | { name: string }; body: string }
  | {
      kind: "sandbox";
      key: string;
      event: Extract<AgentSessionEvent, { kind: "sandbox" }>;
    }
  | { kind: "turn"; key: string; turn: TurnView };

/** A turn while its events arrive. */
interface TurnDraft {
  turnId: string;
  prompt: string | undefined;
  startedAt: string | undefined;
  items: TurnStep[];
  end: TurnEnd | undefined;
}

function turnOf(
  turns: Map<string, TurnDraft>,
  entries: (LogEntry | TurnDraft)[],
  turnId: string,
): TurnDraft {
  const held = turns.get(turnId);
  if (held) return held;
  const before = entries.findLast(
    (entry) => "kind" in entry && entry.kind === "prompt",
  );
  const turn: TurnDraft = {
    turnId,
    prompt: before && "body" in before ? before.body : undefined,
    startedAt: undefined,
    items: [],
    end: undefined,
  };
  turns.set(turnId, turn);
  entries.push(turn);
  return turn;
}

/** Put one turn event into its turn. */
function addTurnEvent(turn: TurnDraft, event: TurnEvent): void {
  if (event.kind === "turn") {
    turn.startedAt = event.createdAt;
    return;
  }
  if (event.kind === "turn-end") {
    turn.end = {
      state: event.state,
      cause: event.cause,
      durationMs: event.durationMs,
      files: event.files,
    };
    return;
  }
  if (event.kind === "tool") {
    const { id, name, target, state } = event.tool;
    const step: TurnStep = {
      kind: "call",
      id,
      tool: event.tool.kind,
      name,
      target,
      state,
    };
    const at = turn.items.findIndex(
      (item) => item.kind === "call" && item.id === step.id,
    );
    if (at < 0) turn.items.push(step);
    else turn.items[at] = step;
    return;
  }
  const at = turn.items.findIndex(
    (item) => item.kind === "message" && item.id === event.messageId,
  );
  const held = at < 0 ? undefined : turn.items[at];
  // A whole reply takes the place of the parts that streamed before it.
  const said =
    event.kind === "reply" || held?.kind !== "message"
      ? event.text
      : held.text + event.text;
  const step: TurnStep = { kind: "message", id: event.messageId, text: said };
  if (at < 0) turn.items.push(step);
  else turn.items[at] = step;
}

/**
 * The parts of one turn as the drawings draw them. An ended turn folds every
 * step but a last message, which is its reply. A running turn draws what
 * Claude said before its first step above the work, and a message after its
 * last step under it, as the reply that streams.
 */
export function turnView(turn: TurnDraft): TurnView {
  const items = turn.items;
  const last = items.at(-1);
  const base = {
    turnId: turn.turnId,
    prompt: turn.prompt,
    startedAt: turn.startedAt,
    end: turn.end,
  };
  if (turn.end) {
    const reply = last?.kind === "message" ? last.text : undefined;
    return {
      ...base,
      lead: [],
      steps: reply === undefined ? items : items.slice(0, -1),
      reply,
    };
  }
  const firstCall = items.findIndex((item) => item.kind === "call");
  const leading = firstCall < 0 ? items : items.slice(0, firstCall);
  const rest = firstCall < 0 ? [] : items.slice(firstCall);
  const streaming = rest.at(-1)?.kind === "message" ? rest.at(-1) : undefined;
  return {
    ...base,
    lead: leading.flatMap((item) =>
      item.kind === "message" ? [item.text] : [],
    ),
    steps: streaming ? rest.slice(0, -1) : rest,
    reply: streaming?.kind === "message" ? streaming.text : undefined,
  };
}

/**
 * The log's entries from a session's events in sequence order. A member's
 * message is a prompt, a sandbox's end its line, and the events of a turn
 * one turn. A turn's end line says who stopped it, so a `stop` event draws
 * no line of its own. The events of a subagent's own thread, a kind that
 * this build does not know and an event without the fields that the panel
 * needs draw nothing.
 */
export function logEntries(
  events: readonly AgentSessionEvent[],
  readerId: string,
): LogEntry[] {
  const entries: (LogEntry | TurnDraft)[] = [];
  const turns = new Map<string, TurnDraft>();
  for (const event of events) {
    const key = String(event.sequence);
    if (event.kind === "message") {
      entries.push({
        kind: "prompt",
        key,
        who: event.actor.id === readerId ? "you" : { name: event.actor.name },
        body: event.body,
      });
      continue;
    }
    if (event.kind === "sandbox") {
      entries.push({ kind: "sandbox", key, event });
      continue;
    }
    const turnEvent = readTurnEvent(event);
    if (!turnEvent || ("thread" in turnEvent && turnEvent.thread !== null))
      continue;
    addTurnEvent(turnOf(turns, entries, turnEvent.turnId), turnEvent);
  }
  return entries.map((entry) =>
    "items" in entry
      ? { kind: "turn", key: "turn-" + entry.turnId, turn: turnView(entry) }
      : entry,
  );
}

/**
 * The time of a turn as the log shows it: `24s`, `1m 48s` or `2h 5m`. A
 * negative time, such as from a server clock ahead of the reader's, is zero.
 */
export function turnTime(milliseconds: number): string {
  const seconds = Math.floor(Math.max(0, milliseconds) / 1_000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** The file's name, which its chip shows: the last part of its path. */
export function fileName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1) || path;
}
