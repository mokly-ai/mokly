import { useRouter } from "expo-router";
import { useCallback, useState } from "react";

import { Action } from "../../components/action";
import { Field } from "../../components/field";
import { formFailure } from "../../components/form-failure";
import { sendMagicLink } from "../../data/auth";
import {
  useConfigurationRead,
  useHeldConfiguration,
} from "../../data/configuration-provider";
import { signUpsClosed } from "../../data/operator-switches";
import { isDesktopShell } from "../../navigation/desktop-shell";
import { nothingToDo, useWrite } from "../../settings/write";

import { DesktopEntryScreen, DesktopSignInWait } from "./desktop-entry-screen";
import { entryClosedCopy } from "./entry-copy";
import type { EntryMode } from "./entry-copy";
import { EntryLayout, signInWaitPanel } from "./entry-layout";
import { useEntryPresses } from "./entry-presses";
import { ProviderActions } from "./entry-providers";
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
 * one-use link, and the same GitHub and Google actions above it.
 *
 * Each action holds its own write. While a write runs, its own control is
 * busy with its working word and the form inserts nothing; a provider's
 * control stays busy until the page leaves for the provider. What a provider
 * answers instead is said in the app's toast, never beside a control: it
 * never relabels Continue with email, marks the Email field or hangs a
 * disclosure under the email form. A press of any sign-in control removes
 * that toast, and so does every state that draws no provider control. A
 * refused link is reported beside Continue with email. A link that the API
 * sent after a newer press opens its page once that press ends without
 * leaving.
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
  const link = useWrite(nothingToDo, email.trim().length > 0);
  const entry = useEntryPresses();

  const submit = useCallback(() => {
    const address = email.trim();
    const mine = entry.press(link.callOff);
    void link.run(() =>
      mine.send(async () => {
        await sendMagicLink({ email: address, returnTo });
        mine.opens(() =>
          router.push(
            `/auth/email?email=${encodeURIComponent(address)}&returnTo=${encodeURIComponent(returnTo)}`,
          ),
        );
      }),
    );
  }, [entry, link, email, returnTo, router]);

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
      providers={<ProviderActions returnTo={returnTo} entry={entry} />}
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
          onPress={submit}
          testID="email-entry"
        />,
      )}
      password={
        account !== undefined && (
          <PasswordSection
            account={account}
            returnTo={returnTo}
            press={entry.press}
          />
        )
      }
    />
  );
}
