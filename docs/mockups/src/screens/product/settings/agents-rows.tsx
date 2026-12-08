import type { Viewport } from "@mokly/mokly";

import { Badge } from "../../../entries/design/badge.mockup";
import { ResponsiveMenu } from "../../../entries/design/responsive-menu.mockup";
import { kindLabels, loginCopy } from "../../../fixtures/agent-logins";
import type {
  LoginAgent,
  LoginKind,
  LoginScope,
} from "../../../fixtures/agent-logins";
import { Action } from "../page-parts";
import { ControlPlaceholder, TextBar } from "../placeholders";

/**
 * The rows of the Agents panes: one agent's login, and the same row while
 * the logins are read.
 */

/** Who reads the pane: owners and admins act on its logins; others read them. */
export type LoginReader = "administrator" | "member";

/** The width of Connect at a section row's size, in px. */
const connectWidth = 84;

/**
 * One agent's login: the agent over the kind of its login, with the menu
 * that replaces or removes it, or over Not connected, with Connect. A login
 * that the provider refused says so beside the agent, as a suspended GitHub
 * account does, and Replace stands before its menu, in Connect's place, size
 * and tone. A phone's row cannot hold Replace and the menu beside the badge,
 * so there Replace stands under the kind, where a suspended account's way
 * back stands, and the row's end keeps the menu. A member reads the same row
 * with no control.
 */
export function LoginRow({
  agent,
  kind,
  refused = false,
  scope,
  reader,
  viewport,
  connect,
}: {
  agent: LoginAgent;
  kind?: LoginKind;
  /** Whether Mokly marked the login as refused, so turns skip it. */
  refused?: boolean;
  scope: LoginScope;
  reader: LoginReader;
  viewport: Viewport;
  /** The drawing of the Connect modal, which Connect and Replace open. */
  connect: string;
}) {
  const instance = scope + "-login-" + agent.toLowerCase();
  const stopped = kind !== undefined && refused;
  const replace = stopped && reader === "administrator" && (
    <Action
      instance={instance + "-replace"}
      label={loginCopy.replace}
      whole={loginCopy.replaceName(agent)}
      size="sm"
      to={connect}
    />
  );
  const menu = (
    <ResponsiveMenu
      moklyInstance={instance}
      accessibilityLabel={"Actions for " + agent}
      title={agent}
      entries={[
        { id: "replace", label: loginCopy.replace },
        { id: "remove", label: loginCopy.remove, danger: true },
      ]}
      open={false}
      hostedSheet
    />
  );
  return (
    <div className="fo-note">
      <div className="fo-note-actions">
        <div className="fo-note-facts">
          <div className="fo-note-head">
            <span className="fo-note-title">{agent}</span>
            {stopped && <Badge label={loginCopy.refused} tone="warning" dot />}
          </div>
          <span className="fo-note-detail">
            {kind ? kindLabels[kind] : loginCopy.notConnected}
          </span>
          {replace && viewport === "mobile" && (
            <div className="review-inline">{replace}</div>
          )}
        </div>
        {reader === "member" ? undefined : stopped ? (
          <>
            {viewport === "desktop" && replace}
            {menu}
          </>
        ) : kind ? (
          menu
        ) : (
          <Action
            instance={instance + "-connect"}
            label={loginCopy.connect}
            whole={loginCopy.title(agent)}
            size="sm"
            to={connect}
          />
        )}
      </div>
    </div>
  );
}

/**
 * One agent's row while the logins are read: the agent is known, so it
 * stays text, and the kind of its login and its control wait.
 */
export function WaitingRow({ agent }: { agent: LoginAgent }) {
  return (
    <div className="fo-note">
      <div className="fo-note-actions">
        <div className="fo-note-facts fo-wait-lines">
          <div className="fo-note-head">
            <span className="fo-note-title">{agent}</span>
          </div>
          <TextBar className="fo-note-detail" width="8em" />
        </div>
        <ControlPlaceholder size="sm" width={connectWidth} />
      </div>
    </div>
  );
}
