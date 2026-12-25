/**
 * The internal pieces that the parts of the Agent tab and the step list share:
 * the frame of a host's glyph, which assistive technology skips because the
 * words beside it name it, words that only assistive technology reads, and the
 * check of an optional slot.
 */

import type { ReactNode } from "react";

/**
 * A host's glyph beside the words that name it. The frame keeps the glyph's
 * own size and colour, and assistive technology skips it.
 */
export function AgentGlyph({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden="true" className="mbk-agent-glyph mbk-reset">
      {children}
    </span>
  );
}

/** Words that only assistive technology reads, such as who sent a message. */
export function AgentHiddenText({ children }: { children: ReactNode }) {
  return <span className="mbk-agent-hidden mbk-reset">{children}</span>;
}

/** Whether a slot holds something to draw. */
export function filled(node: ReactNode): boolean {
  return node !== undefined && node !== null && node !== false && node !== "";
}
