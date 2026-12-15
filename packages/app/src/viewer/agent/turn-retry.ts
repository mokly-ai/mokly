import type { AgentTurnError } from "../../data/agent-sessions";

/**
 * What Try again under a failed turn offers and sends: it stands only where
 * a new message can help, and it sends the messages that started the turn.
 */

/**
 * The error codes of a failed turn after which a new message cannot help:
 * no login can run it, which the no-login notice says in the composer's
 * place, or its starter lost the right to start a turn, by the role or by
 * the Free rule, which refuses the message again.
 */
const settledFailures: ReadonlySet<string> = new Set([
  "login-required",
  "permission-denied",
  "plan-required",
]);

/** Whether a failed turn offers Try again: only where a new message can help. */
export function offersRetry(end: { error: AgentTurnError | null }): boolean {
  return end.error === null || !settledFailures.has(end.error.code);
}

/**
 * The bodies of the messages that started a turn, in the order of its `turn`
 * event, which is oldest first, or nothing when the event names no message
 * or a message that the log does not hold.
 */
export function turnMessages(
  ids: readonly string[],
  bodies: ReadonlyMap<string, string>,
): readonly string[] | undefined {
  const messages: string[] = [];
  for (const id of ids) {
    const body = bodies.get(id);
    if (body === undefined) return undefined;
    messages.push(body);
  }
  return messages.length > 0 ? messages : undefined;
}
