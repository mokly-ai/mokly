import type {
  AgentSession,
  AgentSessionEvent,
} from "../../data/agent-sessions";

/**
 * Which work a session's log shows as Working: a message that waits for its
 * turn, and the turn that then takes it, are one run.
 */

type Message = Extract<AgentSessionEvent, { kind: "message" }>;

/**
 * The oldest message that can wait for a turn, or nothing while a turn runs or
 * no message follows the last turn. A stop and the end of the sandbox drop the
 * messages before them. A message that steered a turn can wait again after it,
 * until a newer message comes. The events do not say whether the turn took such
 * a message, so the caller checks the session's activity.
 */
export function waitingMessage(
  events: readonly AgentSessionEvent[],
): Message | undefined {
  let running = false;
  let steered = false;
  let waiting: Message | undefined;
  for (const event of events) {
    if (event.kind === "message") {
      if (running || steered || waiting === undefined) {
        waiting = event;
        steered = running;
      }
    } else if (event.kind === "turn") {
      running = true;
      waiting = undefined;
    } else if (event.kind === "turn-end" && event.thread === null) {
      running = false;
    } else if (event.kind === "stop" || event.kind === "sandbox") {
      waiting = undefined;
    }
  }
  return running ? undefined : waiting;
}

/** Whether the session's activity says that a message waits or a turn runs. */
export function works(session: AgentSession | undefined): boolean {
  return session?.activity === "waiting" || session?.activity === "running";
}

/**
 * The run that the log shows as Working, by the ID of its first message, or
 * nothing while no work shows. A waiting message keeps its run when its turn
 * starts. `waits` is `works` of the session.
 */
export function shownRun(
  events: readonly AgentSessionEvent[],
  waits: boolean,
): string | undefined {
  let turn: string | undefined;
  for (const event of events) {
    if (event.kind === "turn") turn = event.messageIds[0] ?? event.turnId;
    else if (event.kind === "turn-end" && event.thread === null)
      turn = undefined;
  }
  return turn ?? (waits ? waitingMessage(events)?.messageId : undefined);
}
