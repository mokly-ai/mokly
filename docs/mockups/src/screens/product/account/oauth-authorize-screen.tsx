import { MockLink } from "@mokly/mokly";
import type { Viewport } from "@mokly/mokly";

import { CatalogueLinks } from "../../../components/catalogue-links";
import { onboarding, stateScreenPath } from "../../../fixtures/product-states";
import { Action, StateMessage } from "../page-parts";

import { AccountShell } from "./account-shell";
import type { AuthorizeState, Client } from "./oauth-authorize-parts";
import { Allow, Cancel, cli, desktop, Request } from "./oauth-authorize-parts";

/**
 * The approval page on the app origin, at `/oauth/authorize`, for one known
 * client. It names the browser's account, the client and what the client asks
 * for, and issues the code only when the reader presses Allow. Use another
 * account signs the browser out and returns to sign in. Cancel and every
 * request error go back to the client's redirect, so the page draws its
 * invalid state only for an unknown client or a redirect that the client does
 * not own: that request has no redirect to answer, so it sends nothing, has no
 * reference and offers nothing to press. The page is signed in, so the header
 * names the reader.
 *
 * While the session read runs, the page draws its confirmation: the request
 * comes from the address, so it is known text, every control draws itself
 * disabled, and the line under the title, which names the account the session
 * decides, names the read in its place.
 */
function AuthorizePage({
  client,
  state,
}: {
  client: Client;
  state: AuthorizeState;
}) {
  const id = stateScreenPath(client.path, state);
  const waits = state === "session-loading";
  const title =
    state === "empty"
      ? "This link isn’t valid"
      : state === "done"
        ? "Continue in the Mokly app"
        : "Sign in to the " + client.name;
  const confirmation = (
    <>
      <Request client={client} />
      <div className="fo-account-actions">
        <Allow client={client} state={state} />
        <Action
          label="Use another account"
          to={waits ? undefined : "product/account/sign-in"}
          tone="secondary"
          block
          disabled={waits}
        />
        <Cancel client={client} state={state} />
      </div>
    </>
  );
  if (waits)
    return (
      <AccountShell
        id={id}
        title={title}
        identity={{ kind: "waiting" }}
        wait="Loading your account"
        detail={(name) => name}
      >
        {confirmation}
      </AccountShell>
    );
  return (
    <AccountShell
      id={id}
      title={title}
      detail={
        state === "empty" || state === "done" ? undefined : (
          <>
            Signed in as{" "}
            <span className="fo-account-address">{onboarding.email}</span>
          </>
        )
      }
      identity={{ kind: "signed-in" }}
    >
      {state === "empty" ? (
        <StateMessage error>
          Start again from the Mokly CLI or app.
        </StateMessage>
      ) : state === "done" ? (
        <div className="fo-account-actions">
          <Action
            label="Open Mokly"
            to="product/account/callback"
            tone="primary"
            icon="external"
            block
          />
        </div>
      ) : (
        confirmation
      )}
    </AccountShell>
  );
}

/**
 * The CLI's confirmation. After Allow, the CLI's loopback listener answers on
 * this computer with a page of its own, which the catalogue does not draw. A
 * CLI without a browser sends the page on to the code page instead, which the
 * link below the artboard opens.
 */
export function OAuthAuthorizeScreen(_props: { viewport: Viewport }) {
  return (
    <>
      <AuthorizePage client={cli} state="default" />
      <CatalogueLinks>
        <MockLink to="product/account/oauth-code">
          After Allow, for a CLI on another computer
        </MockLink>
      </CatalogueLinks>
    </>
  );
}

/**
 * A request from an unknown client, or with a redirect that the client does
 * not own, which has nowhere to send its error.
 */
export function OAuthAuthorizeEmptyScreen(_props: { viewport: Viewport }) {
  return <AuthorizePage client={cli} state="empty" />;
}

/** The authorization in flight after Allow, busy on its control. */
export function OAuthAuthorizeLoadingScreen(_props: { viewport: Viewport }) {
  return <AuthorizePage client={cli} state="loading" />;
}

/** The authorization refused, reported beside the control that sent it. */
export function OAuthAuthorizeErrorScreen(_props: { viewport: Viewport }) {
  return <AuthorizePage client={cli} state="error" />;
}

/** The page while the session read runs, in its confirmation's layout. */
export function OAuthAuthorizeSessionLoadingScreen(_props: {
  viewport: Viewport;
}) {
  return <AuthorizePage client={cli} state="session-loading" />;
}

/** The same page for the desktop app, which asks for everything. */
export function OAuthAuthorizeDesktopScreen(_props: { viewport: Viewport }) {
  return <AuthorizePage client={desktop} state="default" />;
}

/**
 * The code handed to the app, while the browser keeps this page: Open Mokly
 * opens the app again.
 */
export function OAuthAuthorizeDesktopDoneScreen(_props: {
  viewport: Viewport;
}) {
  return <AuthorizePage client={desktop} state="done" />;
}
