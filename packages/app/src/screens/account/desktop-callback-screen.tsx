import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";

import { exchangeDesktopCode } from "../../api/desktop-auth";
import { asApiError, unexpectedError } from "../../api/errors";
import type { ApiError } from "../../api/errors";
import { Action } from "../../components/action";
import { ErrorDetails } from "../../components/error-details";
import { Pending, StateMessage } from "../../components/page-parts";
import { StatePlaceholder } from "../../components/placeholders";
import { readSession } from "../../data/auth";
import { replaceAddress } from "../../navigation/address";
import { takeCallbackInput } from "../../navigation/callback-input";
import { isDesktopShell } from "../../navigation/desktop-shell";
import {
  keptDesktopSignIn,
  takeDesktopSignIn,
} from "../../navigation/desktop-sign-in";
import { signInHref } from "../../navigation/destinations";
import { dashboardPath, signInPath } from "../../navigation/paths";
import { one } from "../../navigation/provider-query";
import { validateReturnTo } from "../../navigation/return-to";
import { useSession } from "../../session/context";

import { AccountShell } from "./account-shell";

/** What a refused or failed exchange is called. */
function failureTitle(error: ApiError): string {
  return error.rawReason === "invalid_grant"
    ? "This sign-in has expired"
    : "We couldn’t sign you in";
}

/**
 * A failed landing announces the problem and shows request details for an API
 * failure. Back to sign in opens the window's entry screen.
 */
function Failed({ title, error }: { title: string; error?: ApiError }) {
  return (
    <AccountShell
      screen="account-desktop-callback"
      title={title}
      identity={{ kind: "none" }}
    >
      <StateMessage
        announcement={title}
        error
        details={
          error ? <ErrorDetails reference={error.requestId} /> : undefined
        }
      />
      <div className="fo-account-actions">
        <Action
          label="Back to sign in"
          tone="primary"
          icon="retry"
          block
          href={signInPath}
        />
      </div>
    </AccountShell>
  );
}

/**
 * The desktop landing takes the code and the tab's verifier once, then asks
 * the shell to exchange them. Only that exchange takes the verifier. An OAuth
 * error returns to the entry screen and keeps it, because the approval page
 * keeps its request after Cancel, and its later Allow still sends this window
 * a code. A landing without a code or verifier sends no exchange: it
 * waits for the session read, sends a signed-in window to the dashboard and
 * tells a signed-out one its sign-in has expired. It renders no part of either
 * value.
 */
export function DesktopCallbackScreen() {
  const router = useRouter();
  const { state, adopt, reload } = useSession();
  // Whether the landing started without both values, and so waits for the
  // session read instead of exchanging them.
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<ApiError | undefined>(undefined);
  const started = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Taken from an effect rather than a render, because a render can be
  // repeated or discarded while the captured input and the stored flow cannot.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const input = takeCallbackInput("desktop");
    const desktop = isDesktopShell();
    if (desktop && one(input, "error") !== undefined) {
      const kept = keptDesktopSignIn();
      replaceAddress(router, signInHref(validateReturnTo(kept?.returnTo)));
      return;
    }
    const code = desktop ? one(input, "code") : undefined;
    const attempt = code === undefined ? undefined : takeDesktopSignIn();
    if (code === undefined || attempt === undefined) {
      setMissing(true);
      return;
    }
    void exchangeDesktopCode(code, attempt.verifier)
      .then(readSession)
      .then((session) => {
        if (!mounted.current) return;
        adopt(session);
        replaceAddress(router, validateReturnTo(attempt.returnTo));
      })
      .catch((caught: unknown) => {
        if (!mounted.current) return;
        setError(asApiError(caught) ?? unexpectedError());
      });
  }, [adopt, router]);

  const signedInWithoutInput = missing && state.status === "signed-in";
  useEffect(() => {
    if (signedInWithoutInput) replaceAddress(router, dashboardPath);
  }, [router, signedInWithoutInput]);

  if (error) return <Failed title={failureTitle(error)} error={error} />;
  if (missing && state.status === "signed-out") {
    return <Failed title="This sign-in has expired" />;
  }
  if (missing && state.status === "error") {
    const title = "Mokly couldn’t load";
    return (
      <AccountShell
        screen="account-desktop-callback"
        title={title}
        identity={{ kind: "none" }}
      >
        <StateMessage
          announcement={title}
          error
          details={<ErrorDetails reference={state.error.requestId} />}
          action={
            <Action
              label="Try again"
              tone="primary"
              icon="retry"
              onPress={reload}
            />
          }
        />
      </AccountShell>
    );
  }
  return (
    <AccountShell
      screen="account-desktop-callback"
      title="Signing you in"
      identity={{ kind: "none" }}
    >
      {/* Success replaces the route, so the landing waits as the shared
          landing does: one state card in its placeholder form. The heading
          already says Signing you in, so the card's title is a bar and screen
          readers hear the name. */}
      <Pending label="Signing you in" labelMode="screen-reader-only">
        <StatePlaceholder />
      </Pending>
    </AccountShell>
  );
}
