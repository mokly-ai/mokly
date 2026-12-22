import { useRouter } from "expo-router";
import { useCallback, useState } from "react";

import { Action } from "../../components/action";
import { Field } from "../../components/field";
import { formFailure } from "../../components/form-failure";
import { sendMagicLink, startGitHubSignIn } from "../../data/auth";
import {
  useConfigurationRead,
  useHeldConfiguration,
} from "../../data/configuration-provider";
import { signUpsClosed } from "../../data/operator-switches";
import { isDesktopShell } from "../../navigation/desktop-shell";
import { alwaysSendable, nothingToDo, useWrite } from "../../settings/write";

import { DesktopEntryScreen, DesktopSignInWait } from "./desktop-entry-screen";
import { entryClosedCopy } from "./entry-copy";
import type { EntryMode } from "./entry-copy";
import { EntryLayout, signInWaitPanel } from "./entry-layout";
import { PasswordSection } from "./preview-password";

/**
 * Sign in or sign up. The desktop app's window cannot use the browser's
 * sign-ins, so there the entry opens the browser instead of drawing the form.
 */
export function EntryScreen({
  mode,
  returnTo,
}: {
  mode: EntryMode;
  returnTo: string;
}) {
  if (isDesktopShell()) {
    return <DesktopEntryScreen mode={mode} returnTo={returnTo} />;
  }
  return mode === "sign-in" ? (
    <BrowserSignIn returnTo={returnTo} />
  ) : (
    <BrowserSignUp returnTo={returnTo} />
  );
}

/**
 * The sign-in screen's wait, which the session guard draws while it sends a
 * signed-out reader here, and sign in draws while it waits for the page's
 * configuration answer: the same panel with each control in its waiting form,
 * so nothing moves when sign in replaces it and nothing the reader could type
 * is lost on the way. In the desktop app's window, sign in is the window's own
 * entry, so the guard draws its wait.
 */
export function SignInWait() {
  if (isDesktopShell()) return <DesktopSignInWait />;
  return signInWaitPanel();
}

/**
 * Sign in in a browser tab, which takes the page's configuration answer from
 * the app's root: it waits while the answer is read, also while a read after
 * a failed read runs, and draws the password section where the answer names
 * a shared account. Only sign in mounts this part, so sign up neither waits
 * for the answer nor reads it again after a failed read.
 */
function BrowserSignIn({ returnTo }: { returnTo: string }) {
  const { state, retrying } = useConfigurationRead();
  return (
    <BrowserEntry
      mode="sign-in"
      returnTo={returnTo}
      waiting={state.status === "loading" || retrying}
      account={
        state.status === "ready"
          ? state.value.previewPassword?.account
          : undefined
      }
    />
  );
}

/**
 * Sign up in a browser tab, which takes the answer that the page holds and
 * reads nothing again: it draws its form while the answer is read and after a
 * failed read, and its notice in the form's place where the answer says that
 * new accounts are closed. A refresh of the answer that closes or opens them
 * changes the page in place, and the typed address stays.
 */
function BrowserSignUp({ returnTo }: { returnTo: string }) {
  const closed = signUpsClosed(useHeldConfiguration());
  return <BrowserEntry mode="sign-up" returnTo={returnTo} closed={closed} />;
}

/**
 * Sign in and sign up share one composition and one process: an address, a
 * one-use link, and the same GitHub action beside it.
 *
 * Both actions write, so each holds its own write: a refused GitHub connect is
 * reported beside Continue with GitHub and never relabels Continue with email,
 * marks the Email field or hangs a disclosure under the email form. While a
 * write runs, its own control is busy with its working word and the form
 * inserts nothing; Continue with GitHub stays busy until the page leaves for
 * GitHub.
 *
 * While `waiting`, sign in draws its wait, which is the same `EntryLayout`
 * element as the panel that replaces it. Where its configuration answer names
 * a shared account, the password section follows the email form.
 */
function BrowserEntry({
  mode,
  returnTo,
  waiting = false,
  account,
  closed = false,
}: {
  mode: EntryMode;
  returnTo: string;
  /** Whether sign in waits for the page's configuration answer. */
  waiting?: boolean;
  /** The shared account that sign in's password section signs in. */
  account?: string;
  /** Whether sign up takes no new account, which draws its notice alone. */
  closed?: boolean;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");

  const sent = useCallback(() => {
    router.push(
      `/auth/email?email=${encodeURIComponent(email.trim())}&returnTo=${encodeURIComponent(returnTo)}`,
    );
  }, [email, returnTo, router]);
  const link = useWrite(sent, email.trim().length > 0);
  const github = useWrite(nothingToDo, alwaysSendable);

  const submit = useCallback(
    () => link.run(() => sendMagicLink({ email: email.trim(), returnTo })),
    [link, email, returnTo],
  );
  const authorize = useCallback(
    () =>
      github.run(async () => {
        const connection = await startGitHubSignIn(returnTo);
        github.leave("sign-in", connection);
      }),
    [github, returnTo],
  );

  // GitHub sign-in is not open yet, and that answer is a notice rather than a
  // refused write: there is no request to send again, so the fragment is never
  // handed it and the control keeps its own label. It is still reported beside
  // Continue with GitHub, as every other refusal of that control is.
  const opensSoon = github.error?.reason === "operation-unavailable";
  const connection = formFailure(
    { pending: github.pending, error: opensSoon ? undefined : github.error },
    {},
  );
  // Only an address the API refused belongs on the Email field, and what it
  // says there is the sentence the registered input's invalid variant draws.
  // Everything else about sending the link — a rate limit, a service that is
  // busy — is reported beside the control that sent it.
  const failure = formFailure(link, {
    "validation-failed": {
      field: "email",
      says: "Enter a complete email address.",
    },
  });
  if (waiting) return signInWaitPanel();
  if (closed) {
    return (
      <EntryLayout
        mode={mode}
        notice={
          // In the place where a notice about Continue with GitHub stands,
          // polite, with no way back: nothing failed.
          <section className="fo-notice" role="status">
            {entryClosedCopy}
          </section>
        }
      />
    );
  }
  return (
    <EntryLayout
      mode={mode}
      notice={
        opensSoon && (
          // Everything said about a control is said beside it, so this sits
          // where a cause for Continue with GitHub would. It is its own flush
          // composition and it is polite: nothing failed, there is no request
          // to send again, and no reference worth reporting.
          <section className="fo-notice" role="status">
            GitHub sign-in opens soon. Continue with your email address.
          </section>
        )
      }
      github={connection.around(
        <Action
          label={connection.label(
            "Continue with GitHub",
            "Connecting…",
            "Try again",
          )}
          tone="secondary"
          icon="github"
          block
          write={github}
          operation="Connecting to GitHub"
          onPress={() => void authorize()}
          testID="github-entry"
        />,
      )}
      email={
        <Field
          label="Email"
          name={mode + "-email"}
          type="email"
          value={email}
          onChange={setEmail}
          disabled={link.working}
          error={failure.on("email")}
        />
      }
      submit={failure.around(
        <Action
          label={failure.label("Continue with email", "Sending…", "Try again")}
          tone="primary"
          block
          write={link}
          operation="Sending sign-in link"
          onPress={() => void submit()}
          testID="email-entry"
        />,
      )}
      password={
        account !== undefined && (
          <PasswordSection account={account} returnTo={returnTo} />
        )
      }
    />
  );
}
