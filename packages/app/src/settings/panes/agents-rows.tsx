import { useCallback, useState } from "react";

import { agentLabels, loginKindLabels } from "../../api/labels";
import type { AgentLogin, AgentLoginKind, LoginAgent } from "../../api/types";
import { Action } from "../../components/action";
import { StatusBadge } from "../../components/controls";
import { ControlPlaceholder, TextBar } from "../../components/placeholders";
import { useCompact } from "../../layout/viewport";
import { RowMenu } from "../row-menu";

import { ConnectLogin } from "./agents-connect";
import type { PastedLogins } from "./agents-forms";
import { RemoveLogin } from "./agents-remove";

/**
 * What one Agents pane gives the rows of its logins: whose logins they are,
 * the kinds of login it offers for each agent, whether the reader acts on
 * them, and the pane's own writes.
 */
export interface LoginScope<K extends AgentLoginKind> {
  /** "your", or the workspace's name with its possessive. */
  whose: string;
  /** The kinds the pane offers for each agent, in Connect's order. */
  kinds: Readonly<Record<LoginAgent, readonly [K, ...K[]]>>;
  /** Whether the reader connects, replaces and removes the logins. */
  administers: boolean;
  /** Connect or replace one agent's login from one kind's form. */
  connect: (
    agent: LoginAgent,
    kind: K,
    pasted: PastedLogins,
  ) => Promise<unknown>;
  /** Remove one agent's login. */
  remove: (agent: LoginAgent) => Promise<unknown>;
}

/** The width in px of Connect at a section row's size. */
const connectWidth = 84;

/**
 * One agent over the kind of its login, with the menu that replaces or
 * removes it, or over Not connected, with Connect. A login that its provider
 * refused says so beside the agent, as a suspended GitHub account does, and
 * Replace stands in Connect's place before the menu. A compact row cannot hold
 * Replace and the menu beside the badge, so there Replace stands under the
 * kind. Connect and every Replace open the Connect modal, Replace on the
 * stored kind. A reader who does not administer the login reads the same row
 * with no control.
 */
export function LoginRow<K extends AgentLoginKind>({
  agent,
  login,
  scope,
  onChanged,
}: {
  agent: LoginAgent;
  /** The agent's login, or nothing where the scope has none. */
  login: AgentLogin | undefined;
  scope: LoginScope<K>;
  /** Read the logins again after a write changed them. */
  onChanged: () => void;
}) {
  const compact = useCompact();
  // The kind the Connect modal is open on, or nothing while it is closed.
  const [connecting, setConnecting] = useState<K | undefined>(undefined);
  const [removing, setRemoving] = useState(false);
  const closeConnect = useCallback(() => setConnecting(undefined), []);
  const closeRemove = useCallback(() => setRemoving(false), []);
  const name = agentLabels[agent];
  const kinds = scope.kinds[agent];
  // The stored kind where the pane offers it, else the first kind it offers.
  const openConnect = () =>
    setConnecting(kinds.find((kind) => kind === login?.kind) ?? kinds[0]);
  const refused = login?.state === "refused";
  const replace = refused && scope.administers && (
    <Action
      label="Replace"
      accessibilityLabel={"Replace " + name}
      size="sm"
      onPress={openConnect}
      testID="agent-login-replace"
    />
  );
  const menu = (
    <RowMenu
      label={"Actions for " + name}
      title={name}
      testID="agent-login-actions"
      entries={[
        {
          id: "replace",
          label: "Replace",
          onPress: openConnect,
          testID: "replace-agent-login",
        },
        {
          id: "remove",
          label: "Remove",
          danger: true,
          onPress: () => setRemoving(true),
          testID: "remove-agent-login",
        },
      ]}
    />
  );
  return (
    <div className="fo-note" data-testid={"agent-login-" + agent}>
      <div className="fo-note-actions">
        <div className="fo-note-facts">
          <div className="fo-note-head">
            <span className="fo-note-title">{name}</span>
            {refused && (
              <StatusBadge label="Stopped working" tone="warning" dot />
            )}
          </div>
          <span className="fo-note-detail">
            {login ? loginKindLabels[login.kind] : "Not connected"}
          </span>
          {compact && replace && <div className="review-inline">{replace}</div>}
        </div>
        {!scope.administers ? undefined : login ? (
          <>
            {!compact && replace}
            {menu}
          </>
        ) : (
          <Action
            label="Connect"
            accessibilityLabel={"Connect " + name}
            size="sm"
            onPress={openConnect}
            testID="agent-login-connect"
          />
        )}
      </div>
      {connecting !== undefined && (
        <ConnectLogin
          agent={agent}
          kinds={kinds}
          start={connecting}
          whose={scope.whose}
          send={(kind, pasted) => scope.connect(agent, kind, pasted)}
          onClose={closeConnect}
          onConnected={onChanged}
        />
      )}
      {removing && (
        <RemoveLogin
          agent={agent}
          whose={scope.whose}
          remove={() => scope.remove(agent)}
          onClose={closeRemove}
          onRemoved={onChanged}
        />
      )}
    </div>
  );
}

/**
 * One agent's row while the logins are read: the agent is known, so it stays
 * text, and the kind of its login waits as a bar. The row's control waits in
 * Connect's box for a reader who administers the login; everyone else's row
 * has none.
 */
export function WaitingRow({
  agent,
  administers,
}: {
  agent: LoginAgent;
  administers: boolean;
}) {
  return (
    <div className="fo-note">
      <div className="fo-note-actions">
        <div className="fo-note-facts fo-wait-lines">
          <div className="fo-note-head">
            <span className="fo-note-title">{agentLabels[agent]}</span>
          </div>
          <TextBar className="fo-note-detail" width="8em" />
        </div>
        {administers && <ControlPlaceholder size="sm" width={connectWidth} />}
      </div>
    </div>
  );
}
