import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

import { accessLines } from "../../api/scopes";
import type { Scope, User } from "../../api/types";
import { Facts, StateMessage } from "../../components/page-parts";
import type { PromptAnswer } from "../../navigation/prompt-answer";
import { useSession } from "../../session/context";

import { AccountShell } from "./account-shell";
import type { AccountIdentityKind, ShellWait } from "./account-shell";

/** The approval page's screen name, which every state of it draws. */
const screen = "account-oauth-authorize";

/**
 * Whether an answer to this redirect leaves the browser: an app's own scheme,
 * which the browser hands to the operating system while this page stays.
 */
export function leavesBrowser(redirect: URL): boolean {
  return !["http:", "https:"].includes(redirect.protocol);
}

/** One ruled fact of the page: its name and its value. */
type Fact = readonly [string, ReactNode];

/**
 * What the client asks for, area by area: a fact that the server knows. The
 * device label that a client sends is a name it chose and proves nothing, so
 * the page never shows it.
 */
export function accessFact(scopes: readonly Scope[]): Fact {
  return [
    "Access",
    <ul className="fo-access-list" key="access">
      {accessLines(scopes).map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>,
  ];
}

/** The facts under the title, which the reader decides on. */
export function RequestFacts({ rows }: { rows: readonly Fact[] }) {
  return <Facts ruled rows={rows} />;
}

/** The line under the title: the account that the client would act as. */
export function SignedInLine({ user }: { user: User }) {
  return (
    <>
      Signed in as <span className="fo-account-address">{user.email}</span>
    </>
  );
}

/**
 * The page's panel, loaded or waiting: its title, the line under it, and its
 * body. While the session read runs, `wait` makes the panel the waiting
 * region, and the line names the read in place of the account.
 */
export function AuthorizeLayout({
  title,
  documentTitle,
  identity,
  line,
  wait,
  children,
}: {
  title: string;
  /** The tab's name, which says Mokly only in its suffix. */
  documentTitle: string;
  identity: AccountIdentityKind;
  line?: ReactNode;
  wait?: ShellWait;
  children: ReactNode;
}) {
  const shell = { screen, title, documentTitle, identity };
  return wait ? (
    <AccountShell {...shell} wait={wait} detail={(name) => name}>
      {children}
    </AccountShell>
  ) : (
    <AccountShell {...shell} detail={line}>
      {children}
    </AccountShell>
  );
}

/**
 * A request that cannot be allowed: an unknown client, a redirect that the
 * client does not own, a request error of a website that Mokly has not
 * checked, or a refusal already sent back to the client. It
 * offers nothing to press and discloses no reference, because its way on is
 * to start again from the app that opened it. The header names the reader when
 * the session is known, without waiting for it.
 */
export function InvalidRequest() {
  const { state } = useSession();
  return (
    <AccountShell
      screen={screen}
      title="This link isn’t valid"
      identity={
        state.status === "signed-in"
          ? { kind: "signed-in", user: state.session.user }
          : { kind: "none" }
      }
    >
      <StateMessage error>
        Start again from the app that sent you here.
      </StateMessage>
    </AccountShell>
  );
}

/**
 * A refused request, sent back to the client's redirect at once with its
 * error, as RFC 6749 asks, before any session read. The page replaces itself,
 * so Back does not return to a request that refuses itself again. A redirect
 * that hands the answer to an app leaves the browser on this page, which then
 * says the link is not valid.
 */
export function RefusedRequest({ answer }: { answer: PromptAnswer }) {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    window.location.replace(answer.href);
  }, [answer]);
  return <InvalidRequest />;
}
