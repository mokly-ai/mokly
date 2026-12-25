import type { AgentAttachment } from "../../data/agent-attachments";
import type {
  AgentSessionEvent,
  AgentTurnCause,
  AgentTurnError,
  AgentTurnFile,
  AgentTurnState,
} from "../../data/agent-sessions";

import type { MessageContext, SentMessage } from "./message-context";
import { turnMessages } from "./turn-retry";
import { addStep, stepViews, subagentThreads } from "./turn-steps";
import type { StepDraft, SubagentThread, TurnStep } from "./turn-steps";

/** The events of a turn: its start, its replies, its steps and its end. */
type TurnEvent = Extract<
  AgentSessionEvent,
  { kind: "turn" | "text" | "reply" | "tool" | "turn-end" }
>;

/**
 * How a turn ended, from its `turn-end` event. The files are the paths that
 * the event gives, which can be the runner's masked copies.
 */
export interface TurnEnd {
  state: AgentTurnState;
  cause: AgentTurnCause | null;
  durationMs: number;
  files: readonly AgentTurnFile[];
  error: AgentTurnError | null;
}

/** One turn as the log draws it. */
export interface TurnView {
  turnId: string;
  /**
   * The messages that started the turn, oldest first, which Try again sends
   * again, or nothing while one of them is not in the log.
   */
  messages: readonly SentMessage[] | undefined;
  /**
   * When the turn's first message was sent, for the time of a running turn, or
   * when the turn started, while that message is not in the log.
   */
  startedAt: string | undefined;
  /** What Claude said before its first step, drawn above the work. */
  lead: readonly string[];
  /** The steps that the work folds, in order, each subagent's thread included. */
  steps: readonly TurnStep[];
  /** The reply under the work: the last message of an ended turn, or the one that streams. */
  reply: string | undefined;
  end: TurnEnd | undefined;
}

/** One entry of the log, in the order that the events give. */
export type LogEntry =
  | {
      kind: "prompt";
      key: string;
      who: "you" | { name: string };
      body: string;
      context: MessageContext | null;
      attachments: readonly AgentAttachment[];
    }
  | {
      kind: "sandbox";
      key: string;
      event: Extract<AgentSessionEvent, { kind: "sandbox" }>;
    }
  | { kind: "turn"; key: string; turn: TurnView };

/** A turn while its events arrive. */
interface TurnDraft {
  turnId: string;
  /** The IDs of the messages that started the turn, from its `turn` event. */
  messageIds: readonly string[];
  startedAt: string | undefined;
  items: StepDraft[];
  end: TurnEnd | undefined;
}

function turnOf(
  turns: Map<string, TurnDraft>,
  entries: (LogEntry | TurnDraft)[],
  turnId: string,
): TurnDraft {
  const held = turns.get(turnId);
  if (held) return held;
  const turn: TurnDraft = {
    turnId,
    messageIds: [],
    startedAt: undefined,
    items: [],
    end: undefined,
  };
  turns.set(turnId, turn);
  entries.push(turn);
  return turn;
}

/** Put one turn event into its turn. `sent` holds the time of each message by its ID. */
function addTurnEvent(
  turn: TurnDraft,
  event: TurnEvent,
  sent: ReadonlyMap<string, string>,
): void {
  if (event.kind === "turn") {
    turn.startedAt = sent.get(event.messageIds[0] ?? "") ?? event.createdAt;
    turn.messageIds = event.messageIds;
    return;
  }
  if (event.kind === "turn-end") {
    turn.end = {
      state: event.state,
      cause: event.cause,
      durationMs: event.durationMs,
      files: event.files,
      error: event.error,
    };
    return;
  }
  addStep(turn.items, event);
}

/**
 * The parts of one turn as the drawings draw them. An ended turn folds every
 * step but a last message, which is its reply. A running turn draws what
 * Claude said before its first step above the work, and a message after its
 * last step under it, as the reply that streams. `bodies` holds the log's
 * messages by their IDs.
 */
export function turnView(
  turn: TurnDraft,
  bodies: ReadonlyMap<string, SentMessage>,
): TurnView {
  const items = stepViews(turn.items, turn.end !== undefined);
  const last = items.at(-1);
  const base = {
    turnId: turn.turnId,
    messages: turnMessages(turn.messageIds, bodies),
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
  // A thread stands under the step that started it, so it ends the lead too.
  const firstStep = items.findIndex((item) => item.kind !== "message");
  const leading = firstStep < 0 ? items : items.slice(0, firstStep);
  const rest = firstStep < 0 ? [] : items.slice(firstStep);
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
 * Put one event of a subagent's thread into it, which its own `turn-end` event
 * ends. The events of a thread with no `subagent` event draw nothing.
 */
function addThreadEvent(
  thread: SubagentThread | undefined,
  event: Extract<TurnEvent, { thread: string | null }>,
): void {
  if (thread === undefined) return;
  if (event.kind === "turn-end") thread.draft.ended = true;
  else addStep(thread.draft.items, event);
}

/**
 * The log's entries from a session's events in sequence order. A member's
 * message is a prompt, a sandbox's end its line, and the events of a turn
 * one turn, which holds the messages that its `turn` event names. A turn's
 * end line says who stopped it, so a `stop` event draws no line of its own.
 * A subagent's thread stands in its parent's steps, the turn's own or its
 * parent thread's, where its `subagent` event comes, and holds the events of
 * that thread. A thread with no `subagent` event, or under a parent thread
 * with none, and a kind that this build does not know draw nothing.
 */
export function logEntries(
  events: readonly AgentSessionEvent[],
  readerId: string,
): LogEntry[] {
  const entries: (LogEntry | TurnDraft)[] = [];
  const turns = new Map<string, TurnDraft>();
  const bodies = new Map<string, SentMessage>();
  const sent = new Map<string, string>();
  const threads = subagentThreads(events);
  for (const event of events) {
    const key = String(event.sequence);
    switch (event.kind) {
      case "message":
        bodies.set(event.messageId, event);
        sent.set(event.messageId, event.createdAt);
        entries.push({
          kind: "prompt",
          key,
          who: event.actor.id === readerId ? "you" : { name: event.actor.name },
          body: event.body,
          context: event.context,
          attachments: event.attachments,
        });
        break;
      case "sandbox":
        entries.push({ kind: "sandbox", key, event });
        break;
      case "subagent": {
        const thread = threads.get(event.thread);
        // Only the first event of a thread places it, once.
        if (thread?.start !== event) break;
        const parent =
          event.parentThread === null
            ? turnOf(turns, entries, event.turnId).items
            : threads.get(event.parentThread)?.draft.items;
        parent?.push({ kind: "thread", thread: thread.draft });
        break;
      }
      case "turn":
        addTurnEvent(turnOf(turns, entries, event.turnId), event, sent);
        break;
      case "text":
      case "reply":
      case "tool":
      case "turn-end":
        if (event.thread === null)
          addTurnEvent(turnOf(turns, entries, event.turnId), event, sent);
        else addThreadEvent(threads.get(event.thread), event);
        break;
    }
  }
  return entries.map((entry) =>
    "items" in entry
      ? {
          kind: "turn",
          key: "turn-" + entry.turnId,
          turn: turnView(entry, bodies),
        }
      : entry,
  );
}

/**
 * When the oldest message that can wait for a turn was sent, or nothing while
 * a turn runs or no message follows the last turn. A stop and the end of the
 * sandbox drop the messages before them. A message that steered a turn can
 * wait again after it, until a newer message comes. The events do not say
 * whether the turn took such a message, so the caller checks the session's
 * activity.
 */
export function waitingSince(
  events: readonly AgentSessionEvent[],
): string | undefined {
  let running = false;
  let steered = false;
  let since: string | undefined;
  for (const event of events) {
    if (event.kind === "message") {
      if (running || steered || since === undefined) {
        since = event.createdAt;
        steered = running;
      }
    } else if (event.kind === "turn") {
      running = true;
      since = undefined;
    } else if (event.kind === "turn-end" && event.thread === null) {
      running = false;
    } else if (event.kind === "stop" || event.kind === "sandbox") {
      since = undefined;
    }
  }
  return running ? undefined : since;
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
