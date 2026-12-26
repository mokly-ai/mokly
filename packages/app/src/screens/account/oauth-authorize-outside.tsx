import { useCallback, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

import { asApiError } from "../../api/errors";
import { outsideScopes, outsideWords } from "../../api/outside_clients";
import type { OutsideApp, User } from "../../api/types";
import { Action } from "../../components/action";
import { StatusBadge } from "../../components/controls";
import { ErrorDetails } from "../../components/error-details";
import { Pending, StateMessage } from "../../components/page-parts";
import { factPlaceholder } from "../../components/placeholders";
import { apiOrigin } from "../../config";
import { issueAuthorization, readOutsideApp } from "../../data/oauth";
import { useResource } from "../../data/use-resource";
import { outsideAnswer } from "../../navigation/outside-request";
import type {
  OutsideAsked,
  OutsideRequest,
} from "../../navigation/outside-request";
import { PromptAnswer } from "../../navigation/prompt-answer";
import { RequireSession } from "../../session/guard";

import type { WaitingIdentity } from "./account-shell";
import { Confirmation, WaitingControls } from "./oauth-authorize-confirmation";
import type { Approval } from "./oauth-authorize-confirmation";
import {
  accessFact,
  AuthorizeLayout,
  InvalidRequest,
  leavesBrowser,
  RefusedRequest,
  RequestFacts,
  SignedInLine,
} from "./oauth-authorize-layout";

/** The page's name until the server has named the app. */
const unnamed = "Connect an app";

/** What the reader can allow: a request that breaks no rule. */
type Allowable = Extract<OutsideAsked, { error?: undefined }>;

/**
 * The page until the session and the app are both read: the confirmation's
 * layout. The server answers the app's name and where it sends the access, so
 * these two facts hold bars. The access is known from the address.
 */
function OutsideWait({
  request,
  identity,
}: {
  request: OutsideRequest;
  identity: WaitingIdentity;
}) {
  const { asked } = request;
  return (
    <AuthorizeLayout
      title={unnamed}
      documentTitle={unnamed}
      identity={identity}
      wait={(panel) => <Pending label="Loading your account">{panel}</Pending>}
    >
      <RequestFacts
        rows={[
          factPlaceholder("App", "6em"),
          factPlaceholder("Sends access to", "7em"),
          accessFact("scopes" in asked ? asked.scopes : outsideScopes),
        ]}
      />
      <WaitingControls handsOff={leavesBrowser(request.redirect)} />
    </AuthorizeLayout>
  );
}

/** A failed read of the app: nothing to approve, so only another read helps. */
function Unreadable({
  user,
  reference,
  onRetry,
}: {
  user: User;
  reference: string;
  onRetry: () => void;
}) {
  return (
    <AuthorizeLayout
      title={unnamed}
      documentTitle={unnamed}
      identity={{ kind: "signed-in", user }}
      line={<SignedInLine user={user} />}
    >
      <StateMessage
        title="This app couldn’t load"
        error
        details={<ErrorDetails reference={reference} />}
      />
      <div className="fo-account-actions">
        <Action
          label="Try again"
          tone="primary"
          icon="retry"
          block
          onPress={onRetry}
          testID="read-app-again"
        />
      </div>
    </AuthorizeLayout>
  );
}

/**
 * What the page knows of the app. The title already names an app that Mokly
 * has checked, so only an unchecked name is a fact of its own, with its badge.
 */
function appFacts(app: OutsideApp): readonly (readonly [string, ReactNode])[] {
  const named = [
    "App",
    <span className="fo-fact-badged" key="app">
      {app.name}
      <StatusBadge label={outsideWords.notVerified} tone="warning" />
    </span>,
  ] as const;
  return [
    ...(app.verified ? [] : [named]),
    ["Sends access to", app.host ?? outsideWords.onThisComputer],
  ];
}

/** Whether the page still says what the server now says about the app. */
function sameApp(shown: OutsideApp, now: OutsideApp): boolean {
  return (
    shown.name === now.name &&
    shown.host === now.host &&
    shown.verified === now.verified
  );
}

/**
 * The confirmation of one outside app. Allow sends the name on the page, and
 * the server refuses it once the app has another one. So after a refusal, Try
 * again first reads the app again, and new facts wait for the reader's answer.
 */
function OutsideConfirmation({
  user,
  request,
  asked,
  app,
  onChanged,
  onGone,
}: {
  user: User;
  request: OutsideRequest;
  asked: Allowable;
  app: OutsideApp;
  onChanged: (app: OutsideApp) => void;
  /** The server no longer knows the app or its redirect. */
  onGone: () => void;
}) {
  const refused = useRef(false);
  const approve = useCallback(async () => {
    if (refused.current) {
      const now = await readOutsideApp(
        request.clientId,
        request.redirectUri,
      ).catch((caught: unknown) => {
        if (asApiError(caught)?.reason !== "not-found") throw caught;
        onGone();
      });
      if (now === undefined) return undefined;
      if (!sameApp(app, now)) {
        refused.current = false;
        onChanged(now);
        return undefined;
      }
    }
    refused.current = true;
    const issued = await issueAuthorization({
      ...asked.input,
      client_name: app.name,
    });
    refused.current = false;
    return outsideAnswer(request, issued);
  }, [app, asked, onChanged, onGone, request]);
  const approval = useMemo(
    (): Approval => ({
      title: "Connect " + app.name,
      documentTitle: "Connect " + app.name,
      facts: (
        <RequestFacts rows={[...appFacts(app), accessFact(asked.scopes)]} />
      ),
      allowing: `Allowing ${app.name}`,
      handsOff: leavesBrowser(request.redirect),
      approve,
      refusal: () =>
        outsideAnswer(request, { error: "access_denied", iss: apiOrigin }),
      done: () => (
        <AuthorizeLayout
          title={"Continue in " + app.name}
          documentTitle={"Continue in " + app.name}
          identity={{ kind: "signed-in", user }}
        >
          {null}
        </AuthorizeLayout>
      ),
    }),
    [app, approve, asked, request, user],
  );
  return <Confirmation user={user} approval={approval} />;
}

/**
 * The page for the signed-in reader, once the server says what it knows of the
 * app. An app or a redirect that it does not know is invalid. A request error
 * can then go to the redirect, but never to a website that Mokly has not
 * checked, because no press of the reader comes before it.
 */
function OutsideApproval({
  user,
  request,
}: {
  user: User;
  request: OutsideRequest;
}) {
  const [gone, setGone] = useState(false);
  const { clientId, redirectUri, asked } = request;
  const app = useResource(
    () => readOutsideApp(clientId, redirectUri),
    "outside-app:" + JSON.stringify([clientId, redirectUri]),
  );
  const leave = useCallback(() => setGone(true), []);
  if (gone) return <InvalidRequest />;
  if (app.state.status === "loading")
    return (
      <OutsideWait request={request} identity={{ kind: "signed-in", user }} />
    );
  if (app.state.status === "error") {
    const { error } = app.state;
    return error.reason === "not-found" ? (
      <InvalidRequest />
    ) : (
      <Unreadable
        user={user}
        reference={error.requestId}
        onRetry={app.reload}
      />
    );
  }
  if (asked.error !== undefined) {
    const answer = PromptAnswer.ofOutsideApp(request, app.state.value, {
      error: asked.error,
      iss: apiOrigin,
    });
    return answer ? <RefusedRequest answer={answer} /> : <InvalidRequest />;
  }
  return (
    <OutsideConfirmation
      user={user}
      request={request}
      asked={asked}
      app={app.state.value}
      onChanged={app.set}
      onGone={leave}
    />
  );
}

/**
 * The approval page for an app outside Mokly. The app gives its own name, so
 * the page says what that name is worth: the badge of an app that Mokly has
 * not checked, the domain that receives the access, and the access.
 */
export function OutsideAuthorize({ request }: { request: OutsideRequest }) {
  return (
    <RequireSession
      waiting={<OutsideWait request={request} identity={{ kind: "waiting" }} />}
    >
      {(session) => <OutsideApproval user={session.user} request={request} />}
    </RequireSession>
  );
}
