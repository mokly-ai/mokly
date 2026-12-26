import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { MenuSheet } from "../../../components/responsive-menu";
import { ResponsiveMenu } from "../../../entries/layout/responsive-menu.mockup";
import { Badge } from "../../../entries/status/badge.mockup";
import type { Login, OutsideLogin } from "../../../fixtures/api-keys";
import {
  outsideWords,
  signedInApps,
  verified,
} from "../../../fixtures/api-keys";
import type { ScreenState } from "../../../fixtures/product-states";
import { failureReference } from "../../../fixtures/product-states";
import { accessLines } from "../../../fixtures/scopes";
import type { Host } from "../host";
import { Action, Pending, StateMessage } from "../page-parts";
import { NoteRowPlaceholder } from "../placeholder-rows";

import { revokeMenu } from "./key-list";
import { MenuTriggerPlaceholder } from "./row-placeholders";
import { SettingsSurface } from "./surface";

/** The pane's own drawing, which its controls return to. */
export const signedInAppsPath = "app/settings/signed-in-apps";

/** One row of the list: a Mokly client, or an outside app. */
export type SignedInApp = Login | OutsideLogin;

/**
 * What one signed-in app is called: a Mokly client on the device it named, or
 * an outside app by the name it gave.
 */
export function loginName(login: SignedInApp): string {
  return "app" in login ? login.app.name : login.client + " on " + login.device;
}

/**
 * The line under the name: the device label a Mokly client sent, the domain
 * that receives an outside app's access, or, for an app on a computer, which
 * this list can be read from another computer, that it is one.
 */
function placeOf(login: SignedInApp): string {
  if (!("app" in login)) return login.device;
  return "host" in login.app ? login.app.host : outsideWords.onAComputer;
}

/**
 * Whether a row is the sign-in that this surface runs on: the desktop app's
 * own, which the API marks as current. A browser runs on its session, which
 * is no row of this list.
 */
export function currentIn(host: Host, login: SignedInApp): boolean {
  return host === "window" && "current" in login && login.current === true;
}

/**
 * One signed-in app: the client, the device label it sent, what the reader
 * allowed it, and when it was last used, with revoking behind one three-dot
 * trigger. The device label names the row and proves nothing. The sign-in
 * that this app runs on says so beside its client, because two rows can name
 * the same computer. An outside app takes the device label's place with where
 * its access goes, and one that Mokly has not checked carries the badge
 * beside its name, as on the approval page.
 */
function LoginRow({
  login,
  instance,
  menuOpen,
  current,
}: {
  login: SignedInApp;
  instance: string;
  menuOpen: boolean;
  current: boolean;
}) {
  return (
    <div className="fo-note">
      <div className="fo-note-actions">
        <div className="fo-note-facts">
          <div className="fo-note-head">
            <span className="fo-note-title">
              {"app" in login ? login.app.name : login.client}
            </span>
            {current && (
              <Badge
                moklyInstance={instance + "-this-app"}
                label="This app"
                tone="neutral"
              />
            )}
            {"app" in login && !verified(login.app) && (
              <Badge
                moklyInstance={instance + "-not-verified"}
                label={outsideWords.notVerified}
                tone="warning"
              />
            )}
          </div>
          <span className="fo-note-detail">{placeOf(login)}</span>
          <span className="fo-note-detail">
            {accessLines(login.scopes).join(" · ")}
          </span>
          <span className="fo-note-detail numeric">{login.used}</span>
        </div>
        <ResponsiveMenu
          moklyInstance={instance}
          {...revokeMenu(loginName(login))}
          open={menuOpen}
          hostedSheet
        />
      </div>
    </div>
  );
}

/**
 * Every app the reader signed in, as one list. While the list is read, one
 * placeholder row stands for the apps, with a bar for each of its lines and a
 * placeholder for the row's menu.
 */
function SignedInApps({
  host,
  menuOpen = false,
  waiting = false,
}: {
  host: Host;
  menuOpen?: boolean;
  waiting?: boolean;
}) {
  return (
    <div className="fo-stack">
      <section className="fo-section">
        {waiting ? (
          <NoteRowPlaceholder
            lines={["fo-note-detail", "fo-note-detail", "fo-note-detail"]}
            end={<MenuTriggerPlaceholder />}
          />
        ) : (
          signedInApps.map((login, index) => (
            <LoginRow
              key={loginName(login) + login.used}
              login={login}
              instance={"login-actions-" + index}
              menuOpen={menuOpen && index === 0}
              current={currentIn(host, login)}
            />
          ))
        )}
      </section>
    </div>
  );
}

/**
 * The pane itself: each app that holds a sign-in the reader allowed. Revoking
 * one is a question the pane asks in a modal over itself, so the list keeps
 * its place. On mobile the first row's open menu is a sheet over the whole
 * layer, so it takes the same modal slot. In the desktop app's window, the
 * app's own sign-in is marked.
 */
export function SignedInAppsPane({
  state,
  viewport,
  menuOpen = false,
  host = "browser",
  modal,
  screen,
}: {
  state: ScreenState;
  viewport: Viewport;
  menuOpen?: boolean;
  /** Where the pane runs: a browser tab or the desktop app's window. */
  host?: Host;
  modal?: ReactNode;
  screen?: string;
}) {
  const overlay =
    menuOpen && viewport === "mobile" ? (
      <MenuSheet {...revokeMenu(loginName(signedInApps[0]))} />
    ) : (
      modal
    );
  return (
    <SettingsSurface
      pane="signed-in-apps"
      state={state}
      screen={screen}
      modal={overlay}
      viewport={viewport}
      title="Signed-in apps"
    >
      {state === "loading" ? (
        <Pending label="Loading signed-in apps" labelMode="screen-reader-only">
          <SignedInApps host={host} waiting />
        </Pending>
      ) : state === "error" ? (
        <StateMessage
          title="Signed-in apps couldn’t load"
          error
          reference={failureReference}
          action={
            <Action
              label="Try again"
              to={signedInAppsPath}
              tone="primary"
              size="md"
              icon="retry"
            />
          }
        />
      ) : state === "empty" ? (
        <StateMessage title="No signed-in apps" icon="private" />
      ) : (
        <SignedInApps host={host} menuOpen={menuOpen} />
      )}
    </SettingsSurface>
  );
}

export function SettingsSignedInAppsScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <SignedInAppsPane viewport={viewport} state="default" />;
}

export function SettingsSignedInAppsEmptyScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <SignedInAppsPane viewport={viewport} state="empty" />;
}

export function SettingsSignedInAppsLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <SignedInAppsPane viewport={viewport} state="loading" />;
}

export function SettingsSignedInAppsErrorScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <SignedInAppsPane viewport={viewport} state="error" />;
}

/**
 * The pane in the desktop app's window, whose own sign-in the API marks as
 * current, so its row says that it is this app.
 */
export function SettingsSignedInAppsDesktopScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <SignedInAppsPane
      viewport={viewport}
      state="default"
      host="window"
      screen={signedInAppsPath + "/desktop"}
    />
  );
}

/** The first row's own actions, open, with revoking named by what it does. */
export function SettingsSignedInAppsMenuScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <SignedInAppsPane
      viewport={viewport}
      state="default"
      menuOpen
      screen={signedInAppsPath + "/revoke/menu"}
    />
  );
}
