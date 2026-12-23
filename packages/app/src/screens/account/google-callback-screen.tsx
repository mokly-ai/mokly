import type { ApiError } from "../../api/errors";
import { formError } from "../../api/form-error";
import { Pending } from "../../components/page-parts";
import { verifyGoogleSignIn } from "../../data/auth";
import { takeCallbackInput } from "../../navigation/callback-input";
import { consumeGoogleCallback } from "../../navigation/google-flow";
import { signInPath } from "../../navigation/paths";
import { useSession } from "../../session/context";

import { AccountShell } from "./account-shell";
import {
  namedCard,
  RecoveryState,
  SessionReadFailed,
  sessionReadFailedTitle,
  signUpsClosedRecovery,
  useCallbackAttempt,
  useCallbackExchange,
} from "./provider-callback";
import type { CallbackRecovery } from "./provider-callback";

/**
 * A local invalid flow, the provider's refusal and `google-auth-invalid`,
 * whose cause the landing does not know.
 */
const unfinished: CallbackRecovery = {
  title: "Google sign-in didn’t finish",
  action: "Back to sign in",
  href: signInPath,
};

/**
 * What a refused callback means. Google sign-in has one purpose, so every
 * recovery starts a new flow from sign in.
 */
function refused(error: ApiError): CallbackRecovery {
  if (error.reason === "sign-ups-closed") return signUpsClosedRecovery;
  if (error.reason === "google-auth-invalid") return unfinished;
  if (error.reason === "google-identity-conflict") {
    return {
      title: "Your Mokly account uses another Google account",
      action: "Back to sign in",
      href: signInPath,
    };
  }
  if (error.reason === "operation-unavailable") {
    return {
      title: "Google sign-in opens soon",
      action: "Continue with email",
      href: signInPath,
    };
  }
  const failed: CallbackRecovery = {
    title: "Google sign-in failed",
    action: "Back to sign in",
    href: signInPath,
  };
  // An unverified address has its own way on, which the reason's sentence says.
  return error.reason === "google-email-unverified"
    ? { ...failed, line: formError(error, {}).message }
    : failed;
}

/** Complete Google sign-in, whatever session the tab has. */
export function GoogleCallbackScreen() {
  const { state, reload } = useSession();
  const attempt = useCallbackAttempt(() =>
    consumeGoogleCallback(takeCallbackInput("google-callback")),
  );
  const error = useCallbackExchange(
    attempt?.status === "valid" &&
      (state.status === "signed-in" || state.status === "signed-out")
      ? () =>
          verifyGoogleSignIn({
            code: attempt.code,
            state: attempt.state,
            codeVerifier: attempt.codeVerifier,
          })
      : undefined,
  );

  if (attempt === undefined) return null;

  const recovery =
    attempt.status !== "valid"
      ? unfinished
      : error
        ? refused(error)
        : undefined;
  const sessionError =
    attempt.status === "valid" && state.status === "error"
      ? state.error
      : undefined;
  const title =
    sessionError !== undefined
      ? sessionReadFailedTitle
      : (recovery?.title ?? "Google sign-in");

  return (
    <AccountShell
      screen="account-google-callback"
      title={title}
      identity={
        state.status === "signed-in"
          ? { kind: "signed-in", user: state.session.user }
          : { kind: "none" }
      }
    >
      {sessionError ? (
        <SessionReadFailed error={sessionError} reload={reload} />
      ) : recovery ? (
        <RecoveryState recovery={recovery} error={error} />
      ) : (
        <Pending label="Signing you in">{namedCard}</Pending>
      )}
    </AccountShell>
  );
}
