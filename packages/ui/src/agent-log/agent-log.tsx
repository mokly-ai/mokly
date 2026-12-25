/**
 * The log of an agent session and its plain entries: the member's message,
 * with the chips of its attachments and the larger view of a picture of
 * `agent-log-attachments.tsx`, the agent's reply of `agent-reply.tsx`, a
 * quiet note, Working with the time of a running turn, and a failed turn.
 * The fold of a turn's work, its foot with the changed files and the start
 * of the sandbox are parts of their own. The host gives every word, glyph
 * and control.
 */

import type { ReactNode } from "react";

import {
  AgentGlyph,
  AgentHiddenText,
  filled,
} from "../agent-shared/agent-shared.js";

export {
  AgentPictureView,
  AgentPromptAttachments,
  type AgentSentAttachment,
} from "./agent-log-attachments.js";
export {
  AgentReply,
  type AgentCellAlign,
  type AgentInline,
  type AgentListItem,
  type AgentReplyBlock,
} from "./agent-reply.js";

/**
 * The log: a region that a keyboard reader can scroll, named by `label`,
 * whose newest entries stay at its foot, as a conversation's do, while its
 * entries keep their reading order. A short log starts at its top.
 */
export function AgentLog({
  children,
  label,
}: {
  /** The entries, oldest first. */
  children: ReactNode;
  /** The region's accessible name, such as "Conversation". */
  label: string;
}) {
  return (
    <div
      aria-label={label}
      className="mbk-agent-log mbk-reset"
      role="region"
      tabIndex={0}
    >
      <div className="mbk-agent-log-entries mbk-reset">{children}</div>
    </div>
  );
}

/**
 * The member's message: an ink bubble at the log's end. Assistive technology
 * hears who sent it first.
 */
export function AgentPrompt({
  children,
  who,
}: {
  /** The message. */
  children: ReactNode;
  /** Who sent it, such as "You". */
  who: string;
}) {
  return (
    <div className="mbk-agent-prompt mbk-reset">
      <AgentHiddenText>{who}: </AgentHiddenText>
      {children}
    </div>
  );
}

/**
 * A quiet line of the log in muted ink, such as the note of a stopped turn,
 * of a turn at a limit, or of the sandbox.
 */
export function AgentNote({ children }: { children: ReactNode }) {
  return <p className="mbk-agent-note mbk-reset">{children}</p>;
}

/**
 * The line that ends a running turn, or a message that waits for its turn:
 * its word, such as "Working", and the time. Only the word is a status, so
 * assistive technology announces it once when the line shows, and not at each
 * update of the time, which a reader still reads in the line. The line is not
 * busy, because assistive technology can ignore a status in a busy element.
 */
export function AgentWorking({
  glyph,
  label,
  time,
}: {
  /** The host's running glyph, which assistive technology skips. */
  glyph: ReactNode;
  label: string;
  /** How long the turn has run or the message has waited, such as "1m 12s". */
  time: string;
}) {
  return (
    <p className="mbk-agent-working mbk-reset">
      <AgentGlyph>{glyph}</AgentGlyph>
      <span className="mbk-agent-working-label mbk-reset" role="status">
        {label}
      </span>
      <span className="mbk-agent-time mbk-reset">{time}</span>
    </p>
  );
}

/**
 * A turn that failed, announced as an alert: what failed, the host's one way
 * to try it again, and the host's details of the failure, such as the request
 * reference in a closed disclosure.
 */
export function AgentFailure({
  action,
  details,
  title,
}: {
  /** The host's control, such as Try again. */
  action?: ReactNode;
  /** The host's details of the failure. */
  details?: ReactNode;
  title: string;
}) {
  return (
    <div className="mbk-agent-failure mbk-reset" role="alert">
      <p className="mbk-agent-failure-title mbk-reset">{title}</p>
      {filled(action) && (
        <div className="mbk-agent-failure-action mbk-reset">{action}</div>
      )}
      {details}
    </div>
  );
}
