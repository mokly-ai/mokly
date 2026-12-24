import type { AgentSessionEvent } from "../../../data/agent-sessions";

/**
 * A failed turn of the reader's own session that started with two messages,
 * which waited while the sandbox started, as the log and the tab's retry
 * tests read it.
 */

const createdAt = "2026-12-09T12:00:00Z";

/** The reader, who started the session and sent both messages. */
export const reader = { id: "reader", name: "Jo" };

/** What the pinned runner says of every failed run of Claude Code. */
export const runnerError = "The agent process failed.";

function message(
  sequence: number,
  messageId: string,
  body: string,
): AgentSessionEvent {
  return {
    kind: "message",
    sequence,
    createdAt,
    actor: reader,
    messageId,
    body,
    attachments: [],
    context: null,
  };
}

/**
 * The two messages and the turn that started with both and failed with
 * `code`, if any, and the runner's error. `messageIds` names the messages of
 * the turn, which the log finds among its own.
 */
export function failedTurn(
  code: string | null,
  messageIds: string[] = ["m1", "m2"],
): AgentSessionEvent[] {
  return [
    message(1, "m1", "Change the hero button"),
    message(2, "m2", "Also update the footer"),
    {
      kind: "turn",
      sequence: 3,
      createdAt,
      turnId: "t1",
      model: "opus",
      effort: "high",
      messageIds,
    },
    {
      kind: "turn-end",
      sequence: 4,
      createdAt,
      turnId: "t1",
      thread: null,
      state: "failed",
      cause: null,
      durationMs: 4_000,
      files: [],
      omittedFileCount: 0,
      filesUnavailable: true,
      error: code === null ? null : { code, message: runnerError },
      endReason: null,
    },
  ];
}
