import type { ApiError } from "../../api/errors";
import type { AgentSessionEvent } from "../../data/agent-sessions";

import type { SentMessage } from "./message-context";

/** A retry of a failed turn that still has messages to send. */
export interface KeptRetry {
  /** The messages that Mokly did not take yet, oldest first. */
  rest: readonly SentMessage[];
  /** Whether the retry runs, also after its viewer went. */
  runs: boolean;
  /**
   * The sequence of the newest event that the log showed as the retry began. A
   * message of `rest` after it went from elsewhere, or its answer was lost.
   */
  after: number;
  /** The sequences of the messages that Mokly took from it, oldest first. */
  taken: readonly number[];
  /**
   * Whether a Stop of this window ended it, so that it only waits for the
   * message on its way.
   */
  stopped: boolean;
  /**
   * The refusal that ended it, until the log shows that Mokly took the first
   * message of `rest` after all and only its answer was lost.
   */
  refusal?: ApiError | undefined;
}

/** What makes two messages one: the text and the files. */
function messageKey({ body, attachments = [] }: SentMessage): string {
  return JSON.stringify([body, attachments.map((one) => one.attachmentId)]);
}

/**
 * The messages of a retry that the log does not show as sent since the retry
 * began, such as from another window.
 */
export function unsent(
  { rest, after, taken }: KeptRetry,
  events: readonly AgentSessionEvent[],
): readonly SentMessage[] {
  const went = events
    .filter((event) => event.kind === "message")
    .filter(({ sequence }) => sequence > after && !taken.includes(sequence))
    .map(messageKey);
  return rest.filter((message) => {
    const place = went.indexOf(messageKey(message));
    if (place >= 0) went.splice(place, 1);
    return place < 0;
  });
}

/**
 * The sequence of the first message of a refused retry's rest, when the log shows
 * that Mokly took it. The newest one counts, because an earlier send of the same
 * message can also have lost its answer.
 */
export function lostAnswer(
  { refusal, rest: [next], after, taken }: KeptRetry,
  events: readonly AgentSessionEvent[],
): number | undefined {
  if (!refusal || !next) return undefined;
  return events.findLast(
    (event) =>
      event.kind === "message" &&
      event.sequence > after &&
      !taken.includes(event.sequence) &&
      messageKey(event) === messageKey(next),
  )?.sequence;
}

/** Whether the events hold a Stop after the sequence. */
export function stopAfter(
  events: readonly AgentSessionEvent[] = [],
  sequence: number,
): boolean {
  return events.some(
    (event) => event.kind === "stop" && event.sequence > sequence,
  );
}
