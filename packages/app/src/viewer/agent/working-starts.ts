import type {
  AgentFollowWrite,
  SettledAgentLog,
} from "../../data/agent-follow-state";
import type { AgentSession } from "../../data/agent-sessions";

/** Whether the session's activity says that a message waits or a turn runs. */
export function works(session: AgentSession): boolean {
  return session.activity === "waiting" || session.activity === "running";
}

/**
 * The messages of the work that the log shows as Working: those that the
 * running turn took, or those that can wait for the next turn. It is empty
 * while no work shows, and nothing while the log and the session's activity
 * are of different moments, so that a stale activity starts no work.
 */
function workMessages({
  session,
  events,
}: SettledAgentLog): readonly string[] | undefined {
  let turn: readonly string[] | undefined;
  let waiting: string[] = [];
  for (const event of events) {
    if (event.kind === "message") {
      waiting.push(event.messageId);
    } else if (event.kind === "turn") {
      turn = event.messageIds.length > 0 ? event.messageIds : [event.turnId];
      waiting = [];
    } else if (event.kind === "turn-end" && event.thread === null) {
      turn = undefined;
    } else if (event.kind === "stop" || event.kind === "sandbox") {
      waiting = [];
    }
  }
  if (turn !== undefined || waiting.length === 0) return turn ?? [];
  if (session.lastSequence !== (events.at(-1)?.sequence ?? 0)) return undefined;
  return works(session) ? waiting : [];
}

export type WorkingStarts = ReturnType<typeof workingStarts>;

/**
 * Which complete reads of the shown log show a start of work that a screen
 * reader must hear. Waiting messages and the turn that takes one of them are
 * one start. The first read after the tab or a session opens shows work that
 * was there before, so it is no start, unless the reader started that work
 * from this page: with a message sent since the opening, or as the first work
 * of a session that this page started.
 */
export function workingStarts() {
  const startedSessions = new Set<string>();
  const sentMessages = new Set<string>();
  let before: SettledAgentLog | undefined;
  let last: readonly string[] | undefined;
  return {
    /** Hear what the reader's own write made. */
    wrote(write: AgentFollowWrite) {
      if (write.kind === "session") startedSessions.add(write.session.id);
      else if (write.kind === "start")
        startedSessions.add(write.answer.session.id);
      else if (write.kind === "message" && write.event.kind === "message")
        sentMessages.add(write.event.messageId);
    },
    /** The tab or a session opens. `held` is a read from before that, if any. */
    open(held: SettledAgentLog | undefined) {
      before = held;
      last = undefined;
      sentMessages.clear();
    },
    /** Whether the read shows a start of work. */
    read(settled: SettledAgentLog): boolean {
      if (settled === before) return false;
      const messages = workMessages(settled);
      if (messages === undefined) return false;
      const known = last;
      last = messages;
      if (known !== undefined)
        return (
          messages.length > 0 && !messages.some((id) => known.includes(id))
        );
      const { session, events } = settled;
      const first = events.find((event) => event.kind === "message");
      const startedHere = startedSessions.delete(session.id);
      return messages.some(
        (id) =>
          sentMessages.has(id) || (startedHere && id === first?.messageId),
      );
    },
  };
}
