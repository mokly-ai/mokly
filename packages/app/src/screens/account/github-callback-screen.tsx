import type { ApiError } from "../../api/errors";
import { Pending } from "../../components/page-parts";
import { verifyGitHubCallback } from "../../data/auth";
import { takeCallbackInput } from "../../navigation/callback-input";
import { consumeGitHubCallback } from "../../navigation/github-flow";
import type { GitHubCallbackAttempt } from "../../navigation/github-flow";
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
 * Where a refused attempt is recovered from. The account pane is the one place
 * that starts a signed-in connection, so a connection purpose returns to it.
 */
function recoveryHref(attempt: GitHubCallbackAttempt): string {
  if (attempt.status === "invalid" || attempt.purpose === "sign-in") {
    return "/sign-in";
  }
  return attempt.purpose === "connect" ? "/settings/account" : "/install";
}

function localRecovery(attempt: GitHubCallbackAttempt): CallbackRecovery {
  if (attempt.status !== "invalid" && attempt.purpose === "install-authorize") {
    return {
      title: "Installation wasn’t completed",
      action: "Back to install",
      href: recoveryHref(attempt),
    };
  }
  return {
    title: "GitHub sign-in expired",
    action: "Back to sign in",
    href: recoveryHref(attempt),
  };
}

/**
 * What a refused installation authorization means. Another workspace holding
 * the account is the one refusal only that workspace can undo, so its line
 * says where; GitHub not proving the reader administers the account is the
 * whole message in its title. Every other refusal is the trip not completing.
 */
function installationRefused(
  attempt: GitHubCallbackAttempt,
  error: ApiError,
): CallbackRecovery {
  if (error.reason === "github-installation-conflict") {
    return {
      title: "This GitHub account is connected to another workspace",
      line: "Remove it from that workspace first.",
      action: "Back to install",
      href: recoveryHref(attempt),
    };
  }
  if (error.reason === "permission-denied") {
    return {
      title: "You don’t administer this GitHub account",
      action: "Back to install",
      href: recoveryHref(attempt),
    };
  }
  return localRecovery(attempt);
}

/** What a refused GitHub callback says, and the one way on. */
export function refused(
  attempt: GitHubCallbackAttempt,
  error: ApiError,
): CallbackRecovery {
  if (attempt.status !== "invalid" && attempt.purpose === "install-authorize") {
    return installationRefused(attempt, error);
  }
  if (error.reason === "github-auth-invalid") return localRecovery(attempt);
  if (error.reason === "github-identity-conflict") {
    // An installation authorization is answered above, so what is left is a
    // sign-in or a connection, which is the pair `recoveryHref` already maps.
    const connection =
      attempt.status !== "invalid" && attempt.purpose === "connect";
    return {
      title: "This GitHub account is connected to another Mokly account",
      action: connection ? "Back to account" : "Back to sign in",
      href: recoveryHref(attempt),
    };
  }
  if (error.reason === "sign-ups-closed") return signUpsClosedRecovery;
  if (error.reason === "operation-unavailable") {
    return {
      title: "GitHub sign-in opens soon",
      action: "Continue with email",
      href: recoveryHref(attempt),
    };
  }
  return {
    title: "GitHub sign-in failed",
    action: "Back to sign in",
    href: recoveryHref(attempt),
  };
}

/** Complete GitHub sign-in, account connection or installation authorization. */
export function GitHubCallbackScreen() {
  const { state, reload } = useSession();
  const attempt = useCallbackAttempt(() =>
    consumeGitHubCallback(takeCallbackInput("github-callback")),
  );
  const sessionBound =
    attempt?.status === "valid" && attempt.purpose !== "sign-in";
  const sessionMissing = sessionBound && state.status === "signed-out";
  const error = useCallbackExchange(
    attempt?.status === "valid" &&
      state.status !== "loading" &&
      state.status !== "error" &&
      !sessionMissing
      ? () =>
          verifyGitHubCallback(
            {
              code: attempt.code,
              state: attempt.state,
              codeVerifier: attempt.codeVerifier,
            },
            sessionBound,
          )
      : undefined,
  );

  if (attempt === undefined) return null;

  const recovery =
    attempt.status !== "valid" || sessionMissing
      ? localRecovery(attempt)
      : error
        ? refused(attempt, error)
        : undefined;
  const sessionError =
    attempt.status === "valid" && state.status === "error"
      ? state.error
      : undefined;
  const installation =
    attempt.status !== "invalid" && attempt.purpose === "install-authorize";
  const title =
    sessionError !== undefined
      ? sessionReadFailedTitle
      : (recovery?.title ??
        (installation ? "GitHub installation" : "GitHub sign-in"));
  // While the session read runs, a flow that needs a session draws the
  // identity's placeholder, because the reader who started it is signed in.
  const identity =
    state.status === "signed-in"
      ? ({ kind: "signed-in", user: state.session.user } as const)
      : state.status === "loading" && sessionBound
        ? ({ kind: "waiting" } as const)
        : ({ kind: "none" } as const);

  return (
    <AccountShell
      screen="account-github-callback"
      title={title}
      identity={identity}
    >
      {sessionError ? (
        <SessionReadFailed error={sessionError} reload={reload} />
      ) : recovery ? (
        <RecoveryState recovery={recovery} error={error} />
      ) : installation ? (
        <Pending label="Completing installation">{namedCard}</Pending>
      ) : (
        <Pending label="Signing you in">{namedCard}</Pending>
      )}
    </AccountShell>
  );
}
