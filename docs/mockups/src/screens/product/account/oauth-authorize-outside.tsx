import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { Badge } from "../../../entries/status/badge.mockup";
import type { OutsideApp } from "../../../fixtures/api-keys";
import {
  outsideApps,
  outsideScopes,
  outsideWords,
  verified,
} from "../../../fixtures/api-keys";
import { failureReference, onboarding } from "../../../fixtures/product-states";
import { Action, Facts, StateMessage } from "../page-parts";
import { factPlaceholder } from "../placeholders";

import { AccountShell } from "./account-shell";
import type { AuthorizeState, Client } from "./oauth-authorize-parts";
import { accessFact, Allow, Cancel } from "./oauth-authorize-parts";

/** The folder of the approval page, which holds every outside drawing. */
const folder = "app/account/oauth-authorize";

/** The drawing of an outside app's approval, with its states as variants. */
const outsidePath = folder + "/outside";

/**
 * The states of an outside app's approval: the confirmation, Allow at work and
 * refused, the wait for the session and the app, and the app's failed read.
 */
type OutsideState =
  "default" | "loading" | "error" | "session-loading" | "unreadable";

/**
 * One outside app as the page's controls read it. Its answers go to its own
 * redirect, which the catalogue does not draw, so they lead to no drawing.
 */
function outsideClient(app: OutsideApp): Client {
  return {
    path: outsidePath,
    name: app.name,
    scopes: outsideScopes,
    allowing: "Allowing " + app.name,
  };
}

/** The app's name, with the badge beside it when Mokly has not checked it. */
function appFact(app: OutsideApp): readonly [string, ReactNode] {
  return [
    "App",
    <span className="fo-fact-badged" key="app">
      {app.name}
      <Badge
        moklyInstance="app-not-verified"
        label={outsideWords.notVerified}
        tone="warning"
      />
    </span>,
  ];
}

/**
 * What the page knows of the app, as ruled facts. The title already names an
 * app that Mokly has checked, so the App fact would only repeat it. An app on
 * this computer has no domain to send the access to.
 */
function outsideFacts(
  app: OutsideApp,
): readonly (readonly [string, ReactNode])[] {
  return [
    ...(verified(app) ? [] : [appFact(app)]),
    ["Sends access to", "host" in app ? app.host : outsideWords.onThisComputer],
    accessFact(outsideScopes),
  ];
}

/**
 * The facts while the page waits: the server answers the app's name and where
 * it sends the access only after the session read, so those two hold bars. An
 * outside app holds the two read scopes whatever it asks, so Access is known.
 */
const waitingFacts = [
  factPlaceholder("App", "6em"),
  factPlaceholder("Sends access to", "7em"),
  accessFact(outsideScopes),
] as const;

/** Allow, Use another account and Cancel, in the state that draws them. */
function Controls({ app, state }: { app: OutsideApp; state: AuthorizeState }) {
  const client = outsideClient(app);
  const waits = state === "session-loading";
  return (
    <div className="fo-account-actions">
      <Allow client={client} state={state} />
      <Action
        label="Use another account"
        to={waits ? undefined : "app/account/sign-in"}
        tone="secondary"
        block
        disabled={waits}
      />
      <Cancel client={client} state={state} />
    </div>
  );
}

/** The line under the title: the account that the session names. */
const signedIn = (
  <>
    Signed in as <span className="fo-account-address">{onboarding.email}</span>
  </>
);

/**
 * The approval page for an app outside Mokly, at `/oauth/authorize`. Its title
 * holds the name that the app gave, and the facts say what that name is worth:
 * the badge beside an app that Mokly has not checked, the domain that receives
 * the access, and the access. While the session read runs, the page does not
 * know the app, so it says Connect an app over the confirmation's layout. A
 * failed read of the app has nothing to approve, so its one way on is Try
 * again.
 */
function OutsidePage({
  app,
  id,
  state,
}: {
  app: OutsideApp;
  id: string;
  state: OutsideState;
}) {
  if (state === "session-loading")
    return (
      <AccountShell
        id={id}
        title="Connect an app"
        identity={{ kind: "waiting" }}
        wait="Loading your account"
        detail={(name) => name}
      >
        <Facts ruled rows={waitingFacts} />
        <Controls app={app} state={state} />
      </AccountShell>
    );
  if (state === "unreadable")
    return (
      <AccountShell
        id={id}
        title="Connect an app"
        detail={signedIn}
        identity={{ kind: "signed-in" }}
      >
        <StateMessage
          title="This app couldn’t load"
          error
          reference={failureReference}
        />
        <div className="fo-account-actions">
          <Action
            label="Try again"
            to={outsidePath}
            tone="primary"
            icon="retry"
            block
          />
        </div>
      </AccountShell>
    );
  return (
    <AccountShell
      id={id}
      title={"Connect " + app.name}
      detail={signedIn}
      identity={{ kind: "signed-in" }}
    >
      <Facts ruled rows={outsideFacts(app)} />
      <Controls app={app} state={state} />
    </AccountShell>
  );
}

/** Capy, which Mokly has not checked, waiting for the reader's answer. */
export function OAuthAuthorizeOutsideScreen(_props: { viewport: Viewport }) {
  return (
    <OutsidePage app={outsideApps.capy} id={outsidePath} state="default" />
  );
}

/** Allow at work for Capy, busy on its own control. */
export function OAuthAuthorizeOutsideLoadingScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <OutsidePage
      app={outsideApps.capy}
      id={outsidePath + "/loading"}
      state="loading"
    />
  );
}

/** Allow refused for Capy, reported beside the control that sent it. */
export function OAuthAuthorizeOutsideErrorScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <OutsidePage
      app={outsideApps.capy}
      id={outsidePath + "/error"}
      state="error"
    />
  );
}

/** Claude, which Mokly has checked, so its name stands in the title alone. */
export function OAuthAuthorizeOutsideVerifiedScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <OutsidePage
      app={outsideApps.claude}
      id={outsidePath + "/verified"}
      state="default"
    />
  );
}

/** Cursor, an app on the reader's computer, which is never checked. */
export function OAuthAuthorizeOutsideLocalScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <OutsidePage
      app={outsideApps.cursor}
      id={outsidePath + "/local"}
      state="default"
    />
  );
}

/** The page while the session read runs, before the server names the app. */
export function OAuthAuthorizeOutsideSessionLoadingScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <OutsidePage
      app={outsideApps.capy}
      id={folder + "/outside-session-loading"}
      state="session-loading"
    />
  );
}

/** The read of the app failed for a moment: its reference and Try again. */
export function OAuthAuthorizeOutsideUnreadableScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <OutsidePage
      app={outsideApps.capy}
      id={folder + "/outside-unreadable"}
      state="unreadable"
    />
  );
}
