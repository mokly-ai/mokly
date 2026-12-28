/**
 * The column of the Agent tab, the host tab of the right panel that holds a
 * branch's agent sessions, and the state that its body shows where it holds
 * no log. The host gives every word, glyph and control.
 */

import type { ReactNode } from "react";

import { filled } from "../agent-shared/agent-shared.js";

/**
 * The tab's column: the head, such as the session tab row and the branch
 * line, over a body that scrolls its content between the head and the foot,
 * and the foot, which stays under the body, such as the lines over the
 * composer and the composer. A hairline closes the head. An absent head or
 * foot draws nothing. The column also holds a status that only assistive
 * technology reads. It stays present while it says nothing, so that a word is
 * announced when it appears.
 */
export function AgentTab({
  children,
  foot,
  head,
  status,
}: {
  /** The body: a log, or a state. */
  children: ReactNode;
  /** What stays under the body, in order from the top. */
  foot?: ReactNode;
  /** What stands over the body, in order from the top. */
  head?: ReactNode;
  /** What the status says, such as "Working" as a turn starts. */
  status?: string | undefined;
}) {
  return (
    <div className="mbk-agent-tab mbk-reset">
      <p className="mbk-agent-hidden mbk-reset" role="status">
        {status}
      </p>
      {filled(head) && (
        <div className="mbk-agent-tab-head mbk-reset">{head}</div>
      )}
      <div className="mbk-agent-tab-body mbk-reset">{children}</div>
      {filled(foot) && (
        <div className="mbk-agent-tab-foot mbk-reset">{foot}</div>
      )}
    </div>
  );
}

/**
 * The state in the tab's body where it holds no log, such as a draft's empty
 * session or a branch without sessions: a glyph, a title, an optional line
 * under it and an optional action, centred in the body without a card,
 * because the panel is already its surface.
 */
export function AgentTabState({
  action,
  detail,
  glyph,
  title,
}: {
  /** The host's control, such as a link to billing. */
  action?: ReactNode;
  detail?: string | undefined;
  /** The host's glyph, which assistive technology skips. */
  glyph: ReactNode;
  title: string;
}) {
  return (
    <div className="mbk-agent-state mbk-reset">
      <section className="mbk-agent-state-card mbk-reset">
        <span aria-hidden="true" className="mbk-agent-state-glyph mbk-reset">
          {glyph}
        </span>
        <h3 className="mbk-agent-state-title mbk-reset">{title}</h3>
        {detail !== undefined && (
          <p className="mbk-agent-state-detail mbk-reset">{detail}</p>
        )}
        {filled(action) && (
          <div className="mbk-agent-state-action mbk-reset">{action}</div>
        )}
      </section>
    </div>
  );
}
