/**
 * The frames that stand under the Agent tab's log, over the composer or in
 * its place: a notice of what stops the next message, a quiet line over the
 * composer, such as a credit line or the line of a skipped login, an aside,
 * such as the line that names a session's starter in the composer's place,
 * and the frame of a refused send around the composer. The host gives every
 * word, glyph and control.
 */

import type { ReactNode } from "react";

import { AgentGlyph, filled } from "../agent-shared/agent-shared.js";

/**
 * Where a notice or a line stands: `panel` under the log with the panel's inset, or
 * `plain` without one, in a host's frame that keeps its own, such as a
 * dialog's body.
 */
export type AgentNoticeFrame = "panel" | "plain";

/**
 * A notice of what stops the next message, on the muted surface, as a
 * status: its title, one optional line of why, the host's optional rows,
 * the host's actions, and the host's details, such as a request reference.
 */
export function AgentNotice({
  actions,
  children,
  detail,
  details,
  frame = "panel",
  title,
}: {
  /** The host's controls, such as the one way on. */
  actions?: ReactNode;
  /** The host's rows that the notice names. */
  children?: ReactNode;
  detail?: string | undefined;
  /** The host's details, such as the reference of a failure. */
  details?: ReactNode;
  frame?: AgentNoticeFrame | undefined;
  title: string;
}) {
  return (
    <section
      className="mbk-agent-notice mbk-reset"
      data-frame={frame}
      role="status"
    >
      <p className="mbk-agent-notice-title mbk-reset">{title}</p>
      {detail !== undefined && (
        <p className="mbk-agent-notice-detail mbk-reset">{detail}</p>
      )}
      {children}
      {filled(actions) && (
        <div className="mbk-agent-notice-actions mbk-reset">{actions}</div>
      )}
      {details}
    </section>
  );
}

/**
 * A quiet line over the composer, as a status: the host's glyph, the line's
 * words, which take the room and wrap where they must, and the host's
 * optional control at its end, such as Replace. The `warning` tone draws the
 * glyph in the warning ink, such as for low credits or a skipped login. A
 * line under another joins it as one group. A `plain` line stands without the
 * hairline and the inset, in line with the host's own text.
 */
export function AgentLine({
  action,
  children,
  frame = "panel",
  glyph,
  tone,
}: {
  /** The host's control at the line's end. */
  action?: ReactNode;
  /** The line's words. */
  children: ReactNode;
  frame?: AgentNoticeFrame | undefined;
  /** The host's glyph, which assistive technology skips. */
  glyph: ReactNode;
  tone?: "warning" | undefined;
}) {
  return (
    <div
      className="mbk-agent-line mbk-reset"
      data-action={filled(action) ? "" : undefined}
      data-frame={frame}
      data-tone={tone}
      role="status"
    >
      <AgentGlyph>{glyph}</AgentGlyph>
      <span className="mbk-agent-line-text mbk-reset">{children}</span>
      {action}
    </div>
  );
}

/**
 * A quiet line in muted ink: in the composer's place by default, under a
 * hairline, such as the line that names a session's starter, or `above` the
 * composer, such as the line that says where a draft's first message starts
 * its branch.
 */
export function AgentAside({
  children,
  place = "composer",
}: {
  children: ReactNode;
  place?: "above" | "composer" | undefined;
}) {
  return (
    <p className="mbk-agent-aside mbk-reset" data-place={place}>
      {children}
    </p>
  );
}

/**
 * The frame of a refused send, which stands at rest too, so a refusal that
 * comes or goes keeps the control's node and the reader's focus: the host's
 * optional rows above, such as the branches that a refusal at the
 * workspace's limit counts, then the slot that holds the host's write-failure
 * fragment with its control, such as the composer. The frame lays the
 * fragment out in one column, each part as wide as the frame and 8px apart,
 * so the cause stands directly above the control and the details directly
 * beneath it. `panel` keeps the panel's inset under the log, and `plain`
 * drops it in a host's frame that keeps its own, such as a dialog's body.
 */
export function AgentRefusal({
  children,
  frame = "panel",
  rows,
}: {
  /** The host's write-failure fragment, which holds the control. */
  children: ReactNode;
  frame?: AgentNoticeFrame | undefined;
  /** The host's rows that the refusal names, above the fragment. */
  rows?: ReactNode;
}) {
  return (
    <div className="mbk-agent-refusal mbk-reset" data-frame={frame}>
      {filled(rows) && rows}
      <div className="mbk-agent-refusal-slot mbk-reset">{children}</div>
    </div>
  );
}
