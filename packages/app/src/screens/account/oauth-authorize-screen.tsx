import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { User } from "../../api/types";
import { Action } from "../../components/action";
import { Pending } from "../../components/page-parts";
import { appOrigin } from "../../config";
import { issueAuthorization } from "../../data/oauth";
import {
  allowedAnswer,
  cancelledAnswer,
  readAuthorizationRequest,
} from "../../navigation/oauth-request";
import type { AuthorizationRequest } from "../../navigation/oauth-request";
import { useSession } from "../../session/context";
import { RequireSession } from "../../session/guard";
import { alwaysSendable, nothingToDo, useWrite } from "../../settings/write";

import {
  AuthorizeLayout,
  InvalidRequest,
  RefusedRequest,
  RequestFacts,
} from "./oauth-authorize-layout";

/**
 * Whether the client's redirect leaves the browser: an app's own scheme, as
 * the desktop app's is, which the browser hands to the operating system while
 * this page stays. Allow and Cancel then carry the external glyph, and after
 * Allow the page shows the done state.
 */
function leavesBrowser(request: AuthorizationRequest): boolean {
  const redirect = cancelledAnswer(request, appOrigin);
  return (
    redirect !== undefined && !["http:", "https:"].includes(redirect.protocol)
  );
}

/** The glyph of a control that hands the answer to this client. */
function handOffGlyph(request: AuthorizationRequest) {
  return leavesBrowser(request) ? ("external" as const) : undefined;
}

/**
 * The page while the session read runs: the confirmation's layout. The
 * request comes from the address, so the title, the access and the three
 * controls are known, and the controls draw themselves disabled. The line
 * under the title names the account that the session decides, so it names
 * the read in its place.
 */
function AuthorizeWait({ request }: { request: AuthorizationRequest }) {
  const glyph = handOffGlyph(request);
  return (
    <AuthorizeLayout
      title={"Sign in to the " + request.client.name}
      documentTitle={request.client.words.tab}
      identity={{ kind: "waiting" }}
      wait={(panel) => <Pending label="Loading your account">{panel}</Pending>}
    >
      <RequestFacts scopes={request.scopes} />
      <div className="fo-account-actions">
        <Action label="Allow" tone="primary" icon={glyph} block disabled />
        <Action label="Use another account" tone="secondary" block disabled />
        <Action label="Cancel" tone="quiet" icon={glyph} block disabled />
      </div>
    </AuthorizeLayout>
  );
}

/**
 * The code handed to an app while the browser keeps this page. Open Mokly
 * opens the same address again, so the app takes a second look at the same
 * code.
 */
function Handed({ user, address }: { user: User; address: string }) {
  return (
    <AuthorizeLayout
      title="Continue in the Mokly app"
      documentTitle="Continue in the app"
      identity={{ kind: "signed-in", user }}
    >
      <div className="fo-account-actions">
        <Action
          label="Open Mokly"
          tone="primary"
          icon="external"
          block
          onPress={() => window.location.assign(address)}
          testID="open-mokly"
        />
      </div>
    </AuthorizeLayout>
  );
}

/**
 * The signed-in page. It names the account before the client receives it,
 * and asks for a code only when the reader presses Allow, never on load. The
 * controls are package Buttons, which render no anchor, so no part of the code
 * is ever on the page. Cancel sends `access_denied` to the redirect. Use
 * another account signs this browser out, and the session guard then replaces
 * the page with sign-in, carrying this page's complete address back. A code
 * that arrives after either of the two is never handed on: the reader has
 * turned away from the request.
 */
function Confirmation({
  user,
  request,
}: {
  user: User;
  request: AuthorizationRequest;
}) {
  const { signOut } = useSession();
  const [handed, setHanded] = useState<string | undefined>(undefined);
  // Each Allow attempt takes the next number; Cancel and Use another account
  // take one too, so an attempt still in flight hands nothing on.
  const attempt = useRef(0);
  const mounted = useRef(true);
  const allow = useWrite(nothingToDo, alwaysSendable);
  const signingOut = useWrite(nothingToDo, alwaysSendable);
  const handsOff = leavesBrowser(request);
  const glyph = handOffGlyph(request);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const press = useCallback(
    () =>
      void allow.run(async () => {
        attempt.current += 1;
        const mine = attempt.current;
        const code = await issueAuthorization(request.input);
        const answer = allowedAnswer(request, appOrigin, code);
        if (!mounted.current || mine !== attempt.current || !answer) return;
        if (handsOff) {
          window.location.assign(answer.href);
          setHanded(answer.href);
          return;
        }
        // A web redirect leaves this page, and Allow stays busy until it has.
        allow.leave(answer.href);
      }),
    [allow, handsOff, request],
  );

  const cancel = useCallback(() => {
    const answer = cancelledAnswer(request, appOrigin);
    if (!answer) return;
    attempt.current += 1;
    window.location.assign(answer.href);
  }, [request]);

  const switchAccount = useCallback(
    () =>
      void signingOut.run(async () => {
        attempt.current += 1;
        await signOut();
      }),
    [signOut, signingOut],
  );

  if (handed !== undefined) return <Handed user={user} address={handed} />;
  return (
    <AuthorizeLayout
      title={"Sign in to the " + request.client.name}
      documentTitle={request.client.words.tab}
      identity={{ kind: "signed-in", user }}
      line={
        <>
          Signed in as <span className="fo-account-address">{user.email}</span>
        </>
      }
    >
      <RequestFacts scopes={request.scopes} />
      <div className="fo-account-actions">
        {allow.around(
          <Action
            label={allow.label("Allow", "Allowing…", "Try again")}
            tone="primary"
            icon={glyph}
            block
            write={allow}
            operation={request.client.words.allowing}
            onPress={press}
            testID="allow"
          />,
        )}
        {signingOut.around(
          <Action
            label={signingOut.label(
              "Use another account",
              "Signing out…",
              "Try again",
            )}
            tone="secondary"
            block
            write={signingOut}
            operation="Signing you out"
            onPress={switchAccount}
            testID="use-another-account"
          />,
        )}
        <Action
          label="Cancel"
          tone="quiet"
          icon={glyph}
          block
          onPress={cancel}
          testID="cancel"
        />
      </div>
    </AuthorizeLayout>
  );
}

/**
 * `/oauth/authorize`: one known client asks to act as the reader. The page
 * reads its request from the address first, against the shared list of known
 * clients. An unknown client or a redirect that the client does not own shows
 * the invalid state, sends nothing and asks nobody to sign in. Every other
 * request error goes back to the client's redirect. A browser with no session
 * is sent to sign in, with any method, and comes back to this exact address.
 */
export function OAuthAuthorizeScreen({ search }: { search: string }) {
  const reading = useMemo(
    () => readAuthorizationRequest(search, appOrigin),
    [search],
  );
  if (reading.kind === "invalid") return <InvalidRequest />;
  if (reading.kind === "refused")
    return <RefusedRequest answer={reading.answer} />;
  const { request } = reading;
  return (
    <RequireSession waiting={<AuthorizeWait request={request} />}>
      {(session) => <Confirmation user={session.user} request={request} />}
    </RequireSession>
  );
}
