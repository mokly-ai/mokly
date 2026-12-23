import type { ReactNode } from "react";

import { Badge } from "../../../entries/status/badge.mockup";
import type { OutsideApp } from "../../../fixtures/api-keys";
import {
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
export const folder = "app/account/oauth-authorize";

/** The drawing of an outside app's approval, with its states as variants. */
export const outsidePath = folder + "/outside";

/** The drawing of an app on the reader's computer, and its done state. */
export const localPath = outsidePath + "/local";

/**
 * The states of an outside app's approval: the confirmation, Allow at work and
 * refused, the wait for the session and the app, the app's failed read, and
 * the page that the browser keeps once a custom scheme has opened the app.
 */
type OutsideState =
  "default" | "loading" | "error" | "session-loading" | "unreadable" | "done";

/** Whether the app's redirect is a custom scheme, which opens the app. */
function opensApp(app: OutsideApp): boolean {
  return "local" in app && app.local === "custom-scheme";
}

/**
 * One outside app as the page's controls read it. Its answers go to its own
 * redirect, which the catalogue does not draw. A custom scheme hands the
 * answer to the app and leaves the browser, so Allow and Cancel carry the
 * external glyph, and Allow leads to the page that the browser keeps. A web
 * app's redirect and a loopback address answer in the browser, so they carry
 * none.
 */
function outsideClient(app: OutsideApp): Client {
  const client = {
    path: outsidePath,
    name: app.name,
    scopes: outsideScopes,
    allowing: "Allowing " + app.name,
  };
  return opensApp(app)
    ? { ...client, glyph: "external", allowed: localPath + "/done" }
    : client;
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
 * again. Once a custom scheme has opened the app, the browser keeps the page,
 * which says where to go on and offers nothing to press.
 */
export function OutsidePage({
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
  if (state === "done")
    return (
      <AccountShell
        id={id}
        title={"Continue in " + app.name}
        identity={{ kind: "signed-in" }}
      >
        {null}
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
