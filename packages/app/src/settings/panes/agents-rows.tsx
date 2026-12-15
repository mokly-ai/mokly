import { useCallback, useState } from "react";

import { loginKindLabels } from "../../api/labels";
import type { AgentLogin, AgentLoginKind } from "../../api/types";
import { Action } from "../../components/action";
import { StatusBadge } from "../../components/controls";
import { ControlPlaceholder, TextBar } from "../../components/placeholders";
import { useCompact } from "../../layout/viewport";
import { RowMenu } from "../row-menu";

import { ConnectLogin } from "./agents-connect";
import type { PastedLogins } from "./agents-forms";
import { RemoveLogin } from "./agents-remove";

/**
 * What one Agents pane gives the row of its login: whose login it is, the
 * kinds of login it offers, whether the reader acts on it, and the pane's own
 * writes.
 */
export interface LoginScope<K extends AgentLoginKind> {
  /** "your", or the workspace's name with its possessive. */
  whose: string;
  /** The kinds the pane offers, in the order Connect offers them. */
  kinds: readonly [K, ...K[]];
  /** Whether the reader connects, replaces and removes the login. */
  administers: boolean;
  /** Connect or replace the login from one kind's form. */
  connect: (kind: K, pasted: PastedLogins) => Promise<unknown>;
  /** Remove the login. */
  remove: () => Promise<unknown>;
}

/** The width in px of Connect at a section row's size. */
const connectWidth = 84;

/**
 * Claude over the kind of its login, with the menu that replaces or removes
 * it, or over Not connected, with Connect. A login that its provider refused
 * says so beside Claude, as a suspended GitHub account does, and Replace
 * stands in Connect's place before the menu. A compact row cannot hold
 * Replace and the menu beside the badge, so there Replace stands under the
 * kind. Connect and every Replace open the Connect modal, Replace on the
 * stored kind. A reader who does not administer the login reads the same row
 * with no control.
 */
export function LoginRow<K extends AgentLoginKind>({
  login,
  scope,
  onChanged,
}: {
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
  // The stored kind where the pane offers it, else the first kind it offers.
  const openConnect = () =>
    setConnecting(
      scope.kinds.find((kind) => kind === login?.kind) ?? scope.kinds[0],
    );
  const refused = login?.state === "refused";
  const replace = refused && scope.administers && (
    <Action
      label="Replace"
      accessibilityLabel="Replace Claude"
      size="sm"
      onPress={openConnect}
      testID="agent-login-replace"
    />
  );
  const menu = (
    <RowMenu
      label="Actions for Claude"
      title="Claude"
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
    <div className="fo-note" data-testid="agent-login-claude">
      <div className="fo-note-actions">
        <div className="fo-note-facts">
          <div className="fo-note-head">
            <span className="fo-note-title">Claude</span>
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
            accessibilityLabel="Connect Claude"
            size="sm"
            onPress={openConnect}
            testID="agent-login-connect"
          />
        )}
      </div>
      {connecting !== undefined && (
        <ConnectLogin
          kinds={scope.kinds}
          start={connecting}
          whose={scope.whose}
          send={scope.connect}
          onClose={closeConnect}
          onConnected={onChanged}
        />
      )}
      {removing && (
        <RemoveLogin
          whose={scope.whose}
          remove={scope.remove}
          onClose={closeRemove}
          onRemoved={onChanged}
        />
      )}
    </div>
  );
}

/**
 * Claude's row while the logins are read: the agent is known, so it stays
 * text, and the kind of its login waits as a bar. The row's control waits in
 * Connect's box for a reader who administers the login; everyone else's row
 * has none.
 */
export function WaitingRow({ administers }: { administers: boolean }) {
  return (
    <div className="fo-note">
      <div className="fo-note-actions">
        <div className="fo-note-facts fo-wait-lines">
          <div className="fo-note-head">
            <span className="fo-note-title">Claude</span>
          </div>
          <TextBar className="fo-note-detail" width="8em" />
        </div>
        {administers && <ControlPlaceholder size="sm" width={connectWidth} />}
      </div>
    </div>
  );
}
