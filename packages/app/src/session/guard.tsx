import { useRouter } from "expo-router";
import { useEffect } from "react";
import type { ReactNode } from "react";

import type { Session } from "../api/types";
import { Action } from "../components/action";
import { ErrorDetails } from "../components/error-details";
import { StateMessage } from "../components/page-parts";
import { WindowBand } from "../components/window-band";
import { replaceAddress } from "../navigation/address";
import { signInHref } from "../navigation/destinations";
import { SignInWait } from "../screens/account/entry-screen";

import { useSession } from "./context";

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="folio-root fo-account" data-mkc-screen="app-session">
      <WindowBand />
      <main id="main" className="fo-account-main">
        <div className="fo-account-panel">
          <div className="fo-account-content">{children}</div>
        </div>
      </main>
    </div>
  );
}

/**
 * A route that opens for a signed-in reader and for one who is not signed in.
 * It waits for the session read, because the read decides what the route
 * draws, and then draws `children` with the session, or with none for a
 * signed-out reader.
 */
export function WithReader({
  children,
  waiting,
}: {
  children: (session: Session | undefined) => ReactNode;
  /**
   * The destination's waiting layout while the session read runs, with the
   * identity's placeholder in its header.
   */
  waiting: ReactNode;
}) {
  const { state, reload } = useSession();
  if (state.status === "loading") return <>{waiting}</>;
  if (state.status === "error") {
    return (
      <Frame>
        <StateMessage
          title="Mokly couldn’t load"
          error
          details={<ErrorDetails reference={state.error.requestId} />}
          action={
            <Action
              label="Try again"
              tone="primary"
              size="md"
              icon="retry"
              onPress={reload}
            />
          }
        />
      </Frame>
    );
  }
  return (
    <>{children(state.status === "signed-in" ? state.session : undefined)}</>
  );
}

/**
 * Send a signed-out reader to sign in, with this exact location as the
 * destination to resume, so a private deep link returns to itself. It draws
 * the sign-in screen's wait until sign in replaces it: that is the screen the
 * reader goes to, and the destination is not theirs to open yet.
 */
export function ToSignIn({
  returnTo,
}: {
  /** Pin the intended route while a preceding client transition settles. */
  returnTo?: string;
}) {
  const router = useRouter();
  useEffect(() => {
    replaceAddress(router, signInHref(returnTo));
  }, [returnTo, router]);
  return <SignInWait />;
}

/**
 * Every product route but the viewer of a public project needs the reader
 * signed in. Signing out sends them to sign in, as `ToSignIn` does. While the
 * session read runs, the route draws its destination's wait, because a
 * signed-in reader is the one who usually arrives.
 */
export function RequireSession({
  children,
  returnTo,
  waiting,
}: {
  children: (session: Session) => ReactNode;
  returnTo?: string;
  waiting: ReactNode;
}) {
  return (
    <WithReader waiting={waiting}>
      {(session) =>
        session ? children(session) : <ToSignIn returnTo={returnTo} />
      }
    </WithReader>
  );
}
