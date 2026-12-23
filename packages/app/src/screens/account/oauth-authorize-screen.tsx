import { useMemo } from "react";

import type { User } from "../../api/types";
import { Action } from "../../components/action";
import { Pending } from "../../components/page-parts";
import { apiOrigin, appOrigin } from "../../config";
import { issueAuthorization } from "../../data/oauth";
import {
  allowedAnswer,
  cancelledAnswer,
  readAuthorizationRequest,
} from "../../navigation/oauth-request";
import type { AuthorizationRequest } from "../../navigation/oauth-request";
import { RequireSession } from "../../session/guard";

import { Confirmation, WaitingControls } from "./oauth-authorize-confirmation";
import type { Approval } from "./oauth-authorize-confirmation";
import {
  accessFact,
  AuthorizeLayout,
  InvalidRequest,
  leavesBrowser,
  RefusedRequest,
  RequestFacts,
} from "./oauth-authorize-layout";
import { OutsideAuthorize } from "./oauth-authorize-outside";

/** Whether this client's redirect opens an app, as the desktop app's does. */
function handsOff(request: AuthorizationRequest): boolean {
  const redirect = cancelledAnswer(request, appOrigin);
  return redirect !== undefined && leavesBrowser(redirect);
}

/**
 * The page while the session read runs: the confirmation's layout. The
 * request comes from the address, so the title, the access and the three
 * controls are known, and the controls draw themselves disabled. The line
 * under the title names the account that the session decides, so it names
 * the read in its place.
 */
function AuthorizeWait({ request }: { request: AuthorizationRequest }) {
  return (
    <AuthorizeLayout
      title={"Sign in to the " + request.client.name}
      documentTitle={request.client.words.tab}
      identity={{ kind: "waiting" }}
      wait={(panel) => <Pending label="Loading your account">{panel}</Pending>}
    >
      <RequestFacts rows={[accessFact(request.scopes)]} />
      <WaitingControls handsOff={handsOff(request)} />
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

/** What the confirmation says for one known client. */
function knownApproval(request: AuthorizationRequest, user: User): Approval {
  return {
    title: "Sign in to the " + request.client.name,
    documentTitle: request.client.words.tab,
    facts: <RequestFacts rows={[accessFact(request.scopes)]} />,
    allowing: request.client.words.allowing,
    handsOff: handsOff(request),
    approve: async () => {
      const issued = await issueAuthorization(request.input);
      return allowedAnswer(request, appOrigin, issued.code);
    },
    refusal: () => cancelledAnswer(request, appOrigin),
    done: (address) => <Handed user={user} address={address} />,
  };
}

/** The confirmation of one known client, for the signed-in reader. */
function KnownConfirmation({
  user,
  request,
}: {
  user: User;
  request: AuthorizationRequest;
}) {
  const approval = useMemo(() => knownApproval(request, user), [request, user]);
  return <Confirmation user={user} approval={approval} />;
}

/**
 * `/oauth/authorize`: one client asks to act as the reader. The page reads its
 * request from the address first, against the shared list of known clients. A
 * request without a client, or with a redirect that the client may not use,
 * shows the invalid state, sends nothing and asks nobody to sign in. Every
 * other request error of a known client goes back to its redirect. A browser
 * with no session is sent to sign in, with any method, and comes back to this
 * exact address. Only the server can name any other client, so that request
 * goes on in `OutsideAuthorize`.
 */
export function OAuthAuthorizeScreen({ search }: { search: string }) {
  const reading = useMemo(
    () => readAuthorizationRequest(search, appOrigin, apiOrigin),
    [search],
  );
  if (reading.kind === "invalid") return <InvalidRequest />;
  if (reading.kind === "refused")
    return <RefusedRequest answer={reading.answer} />;
  if (reading.kind === "outside")
    return <OutsideAuthorize request={reading.request} />;
  const { request } = reading;
  return (
    <RequireSession waiting={<AuthorizeWait request={request} />}>
      {(session) => <KnownConfirmation user={session.user} request={request} />}
    </RequireSession>
  );
}
