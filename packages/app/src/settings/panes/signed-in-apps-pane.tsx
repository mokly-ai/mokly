import { useCallback, useState } from "react";

import { loginClient } from "../../api/oauth_clients";
import { outsideLogin, outsideWords } from "../../api/outside_clients";
import { accessLines } from "../../api/scopes";
import type { OAuthLogin } from "../../api/types";
import { StatusBadge } from "../../components/controls";
import { Pending, StateMessage } from "../../components/page-parts";
import { NoteRowPlaceholder } from "../../components/placeholder-rows";
import { PaneResource } from "../../components/resource-state";
import { listLogins } from "../../data/oauth";
import { useResource } from "../../data/use-resource";
import { useSession } from "../../session/context";
import { RowMenu } from "../row-menu";

import { usedLine } from "./key-words";
import { MenuTriggerPlaceholder } from "./row-placeholders";
import { RevokeLogin } from "./signed-in-apps-revoke";

/**
 * What one signed-in app is called: a Mokly client on the device it named, or
 * an outside app by the name it gave.
 */
function loginName(login: OAuthLogin): string {
  const client = loginClient(login).name;
  return login.deviceLabel ? client + " on " + login.deviceLabel : client;
}

/**
 * One signed-in app: the client, the device label it sent, what the reader
 * allowed it, and when it was last used, with revoking behind one three-dot
 * trigger. The device label names the row and proves nothing. The sign-in
 * that this app runs on says so beside its client, because two rows can name
 * the same computer. An outside app has the domain that receives its access in
 * place of the label, and a badge beside a name that Mokly has not checked.
 */
function LoginRow({
  login,
  now,
  onRevoked,
}: {
  login: OAuthLogin;
  now: Date;
  onRevoked: () => void;
}) {
  const [revoking, setRevoking] = useState(false);
  const close = useCallback(() => setRevoking(false), []);
  const name = loginName(login);
  const outside = outsideLogin(login);
  const place = outside
    ? (outside.host ?? outsideWords.onAComputer)
    : login.deviceLabel;
  return (
    <div className="fo-note">
      <div className="fo-note-actions">
        <div className="fo-note-facts">
          <div className="fo-note-head">
            <span className="fo-note-title">{loginClient(login).name}</span>
            {login.current && <StatusBadge label="This app" tone="neutral" />}
            {outside && !outside.verified && (
              <StatusBadge label={outsideWords.notVerified} tone="warning" />
            )}
          </div>
          {place && <span className="fo-note-detail">{place}</span>}
          <span className="fo-note-detail">
            {accessLines(login.scopes).join(" · ")}
          </span>
          <span className="fo-note-detail numeric">
            {usedLine(login.lastUsedAt, now)}
          </span>
        </div>
        <RowMenu
          label={"Actions for " + name}
          title={name}
          testID={"login-actions-" + login.id}
          entries={[
            {
              id: "revoke",
              label: "Revoke",
              danger: true,
              onPress: () => setRevoking(true),
              testID: "revoke-" + login.id,
            },
          ]}
        />
      </div>
      {revoking && (
        <RevokeLogin
          login={login}
          name={name}
          onClose={close}
          onRevoked={onRevoked}
        />
      )}
    </div>
  );
}

/**
 * The apps while they are read: one placeholder row stands for them, with a
 * bar for each of its lines and a placeholder for the row's menu.
 */
export function SignedInAppsWait() {
  return (
    <div className="fo-stack">
      <section className="fo-section">
        <NoteRowPlaceholder
          lines={["fo-note-detail", "fo-note-detail", "fo-note-detail"]}
          end={<MenuTriggerPlaceholder />}
        />
      </section>
    </div>
  );
}

/**
 * Each app that holds a sign-in the reader allowed, as one list. Revoking one
 * is a question the pane asks in a modal over itself, so the list keeps its
 * place. A browser runs on its session, which is no sign-in of this list, so
 * only an app's own sign-in is marked as this app. Revoking that one reads
 * the session again, which signs this app out once its sign-in has gone.
 */
export function SignedInAppsPane() {
  const logins = useResource(listLogins, "signed-in-apps");
  const { reload } = useSession();
  const revoked = useCallback(
    (login: OAuthLogin) => {
      logins.reload();
      if (login.current) void reload();
    },
    [logins, reload],
  );
  return (
    <PaneResource
      resource={logins.state}
      waiting={
        <Pending label="Loading signed-in apps" labelMode="screen-reader-only">
          <SignedInAppsWait />
        </Pending>
      }
      failure="Signed-in apps couldn’t load"
      onRetry={logins.reload}
    >
      {(items) => {
        const now = new Date();
        return items.length === 0 ? (
          <StateMessage title="No signed-in apps" icon="private" />
        ) : (
          <div className="fo-stack">
            <section className="fo-section">
              {items.map((login) => (
                <LoginRow
                  key={login.id}
                  login={login}
                  now={now}
                  onRevoked={() => revoked(login)}
                />
              ))}
            </section>
          </div>
        );
      }}
    </PaneResource>
  );
}
