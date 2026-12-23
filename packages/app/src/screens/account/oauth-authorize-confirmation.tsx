import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import type { User } from "../../api/types";
import { Action } from "../../components/action";
import { useSession } from "../../session/context";
import { alwaysSendable, nothingToDo, useWrite } from "../../settings/write";

import { AuthorizeLayout, SignedInLine } from "./oauth-authorize-layout";

/** What the confirmation says for one client, and where its answers go. */
export interface Approval {
  title: string;
  /** The tab's name, which says Mokly only in its suffix. */
  documentTitle: string;
  /** What the client asks for, under the title. */
  facts: ReactNode;
  /** What screen readers hear while Allow runs. */
  allowing: string;
  /**
   * Whether the answer leaves the browser: an app's own scheme, which the
   * browser hands to the operating system while this page stays. Allow and
   * Cancel then carry the external glyph, and Allow ends in `done`.
   */
  handsOff: boolean;
  /**
   * Ask for the code after Allow, and answer where it goes. Nothing when the
   * page now says something new, so the reader has to decide again.
   */
  approve: () => Promise<URL | undefined>;
  /** Where Cancel sends the refusal. */
  refusal: () => URL | undefined;
  /** What the page shows once an app has the code at `address`. */
  done: (address: string) => ReactNode;
}

/** The glyph of a control that hands the answer to an app. */
function handOffGlyph(handsOff: boolean) {
  return handsOff ? ("external" as const) : undefined;
}

/** The confirmation's three controls while a read decides what they answer. */
export function WaitingControls({ handsOff }: { handsOff: boolean }) {
  const glyph = handOffGlyph(handsOff);
  return (
    <div className="fo-account-actions">
      <Action label="Allow" tone="primary" icon={glyph} block disabled />
      <Action label="Use another account" tone="secondary" block disabled />
      <Action label="Cancel" tone="quiet" icon={glyph} block disabled />
    </div>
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
export function Confirmation({
  user,
  approval,
}: {
  user: User;
  approval: Approval;
}) {
  const { signOut } = useSession();
  const [handed, setHanded] = useState<string | undefined>(undefined);
  // Each Allow attempt takes the next number; Cancel and Use another account
  // take one too, so an attempt still in flight hands nothing on.
  const attempt = useRef(0);
  const mounted = useRef(true);
  const allow = useWrite(nothingToDo, alwaysSendable);
  const signingOut = useWrite(nothingToDo, alwaysSendable);
  const { handsOff, approve, refusal } = approval;
  const glyph = handOffGlyph(handsOff);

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
        const answer = await approve();
        if (!mounted.current || mine !== attempt.current || !answer) return;
        if (handsOff) {
          window.location.assign(answer.href);
          setHanded(answer.href);
          return;
        }
        // A web redirect leaves this page, and Allow stays busy until it has.
        allow.leave(answer.href);
      }),
    [allow, approve, handsOff],
  );

  const cancel = useCallback(() => {
    const answer = refusal();
    if (!answer) return;
    attempt.current += 1;
    window.location.assign(answer.href);
  }, [refusal]);

  const switchAccount = useCallback(
    () =>
      void signingOut.run(async () => {
        attempt.current += 1;
        await signOut();
      }),
    [signOut, signingOut],
  );

  if (handed !== undefined) return <>{approval.done(handed)}</>;
  return (
    <AuthorizeLayout
      title={approval.title}
      documentTitle={approval.documentTitle}
      identity={{ kind: "signed-in", user }}
      line={<SignedInLine user={user} />}
    >
      {approval.facts}
      <div className="fo-account-actions">
        {allow.around(
          <Action
            label={allow.label("Allow", "Allowing…", "Try again")}
            tone="primary"
            icon={glyph}
            block
            write={allow}
            operation={approval.allowing}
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
