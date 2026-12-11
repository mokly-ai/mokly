import type { Viewport } from "@mokly/mokly";

import type { Login } from "../../../fixtures/api-keys";
import { logins } from "../../../fixtures/api-keys";
import { Action } from "../page-parts";

import { SettingsModal } from "./settings-modal";
import {
  currentIn,
  loginName,
  SignedInAppsPane,
  signedInAppsPath,
} from "./signed-in-apps-pane";

/** The first row, whose menu opens the confirmation in a browser. */
const first = logins[0];

/** The desktop app's own sign-in, which its window revokes from its row. */
const own = logins.find((login) => currentIn("window", login)) ?? first;

/**
 * Revoking is asked over the row it belongs to, so the reader keeps sight of
 * which app on which device they are answering for. The danger control names
 * the app it signs out. Revoking the sign-in that this app runs on signs the
 * reader out of this app, so the question says that instead. While the write
 * runs, the danger control carries the wait and Keep signed in waits disabled.
 */
function RevokeModal({
  login,
  current = false,
  working = false,
}: {
  login: Login;
  current?: boolean;
  working?: boolean;
}) {
  return (
    <SettingsModal
      title={"Revoke " + loginName(login) + "?"}
      instance="login-revoke"
    >
      <span className="fo-note-detail">
        {current
          ? "This signs you out of this app."
          : "It stops working until you sign it in again."}
      </span>
      <div className="review-inline">
        <Action
          label={working ? "Revoking…" : "Revoke " + login.client}
          tone="danger"
          size="md"
          busy={working ? "Revoking " + login.client : undefined}
        />
        <Action
          label="Keep signed in"
          tone="quiet"
          size="md"
          to={current ? signedInAppsPath + "/desktop" : signedInAppsPath}
          disabled={working}
        />
      </div>
    </SettingsModal>
  );
}

export function SettingsSignedInAppsRevokeScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <SignedInAppsPane
      viewport={viewport}
      state="default"
      screen={signedInAppsPath + "/revoke"}
      modal={<RevokeModal login={first} />}
    />
  );
}

/** The write in flight, on its own control alone. */
export function SettingsSignedInAppsRevokeLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <SignedInAppsPane
      viewport={viewport}
      state="default"
      screen={signedInAppsPath + "/revoke/loading"}
      modal={<RevokeModal login={first} working />}
    />
  );
}

/**
 * The desktop app's window revoking its own sign-in, over the row that says it
 * is this app: the question warns that the reader signs out of this app.
 */
export function SettingsSignedInAppsRevokeCurrentScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <SignedInAppsPane
      viewport={viewport}
      state="default"
      host="window"
      screen={signedInAppsPath + "/revoke/current"}
      modal={<RevokeModal login={own} current />}
    />
  );
}
