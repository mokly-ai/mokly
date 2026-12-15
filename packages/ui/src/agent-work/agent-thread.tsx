/**
 * A read-only child thread in a turn's work, such as a subagent's, which the
 * host puts in the work's list under the step that started it: a native
 * disclosure whose line gives the host's glyph, the thread's title, such as
 * the subagent's description, which wraps rather than shortens, and the
 * host's count of its steps. Its list holds the thread's steps in order, as
 * the work's list does, a thread of its own included, and then its reply.
 * The thread holds no control, because the reader only reads it. The host
 * holds whether the fold is open, such as open while the thread runs, and
 * receives each toggle of the reader. The disclosure opens and closes without
 * a script, so a static depiction draws it as it is.
 */

import type { ReactNode } from "react";

import { AgentReply, type AgentReplyBlock } from "../agent-log/agent-reply.js";
import { AgentGlyph, AgentHiddenText } from "../agent-shared/agent-shared.js";

import { AgentSteps, type AgentWorkStep } from "./agent-steps.js";
import { foldToggle } from "./fold-toggle.js";

export function AgentThread({
  disclosureGlyph,
  glyph,
  kind,
  onOpenChange,
  open,
  reply,
  steps,
  summary,
  title,
  who,
}: {
  /** The host's glyph that turns while the fold opens, such as a chevron. */
  disclosureGlyph: ReactNode;
  /** The host's glyph of the thread, which assistive technology skips. */
  glyph: ReactNode;
  /**
   * What the thread is, which assistive technology hears before a title
   * that does not say it, such as "Subagent".
   */
  kind?: string | undefined;
  /** Receives the open state that the reader moves the fold to. */
  onOpenChange?: ((open: boolean) => void) | undefined;
  /** Whether the fold shows the thread's steps and its reply. */
  open: boolean;
  /** The thread's reply, which its list shows in full after its steps. */
  reply?: readonly AgentReplyBlock[] | undefined;
  /** The thread's steps in the order that they ran. */
  steps: readonly AgentWorkStep[];
  /** The count of the thread's steps, such as "3 tool calls". */
  summary: string;
  /** The thread's title, such as the subagent's description. */
  title: string;
  /** The agent's name, which assistive technology hears before its words. */
  who: string;
}) {
  return (
    <details
      className="mbk-agent-thread mbk-reset"
      onToggle={foldToggle(open, onOpenChange)}
      open={open}
    >
      <summary className="mbk-agent-thread-line mbk-reset">
        <span
          aria-hidden="true"
          className="mbk-agent-glyph mbk-agent-work-mark mbk-reset"
        >
          {disclosureGlyph}
        </span>
        <AgentGlyph>{glyph}</AgentGlyph>
        <span className="mbk-agent-thread-title mbk-reset">
          {kind !== undefined && <AgentHiddenText>{kind}: </AgentHiddenText>}
          {title}
        </span>
        <span className="mbk-agent-thread-count mbk-reset">
          <AgentHiddenText>, </AgentHiddenText>
          {summary}
        </span>
      </summary>
      <AgentSteps steps={steps} who={who}>
        {reply !== undefined && (
          <li className="mbk-agent-thread-reply mbk-reset">
            <AgentReply blocks={reply} who={who} />
          </li>
        )}
      </AgentSteps>
    </details>
  );
}
