import type { ToastOptions } from "@firna/ui/toast";
import { useCallback, useEffect, useRef } from "react";

import type { ApiError } from "../../api/errors";
import { formError } from "../../api/form-error";
import { Action } from "../../components/action";
import { startGitHubSignIn, startGoogleSignIn } from "../../data/auth";
import type { PageTrip } from "../../navigation/leave-page";
import { alwaysSendable, nothingToDo, useWrite } from "../../settings/write";

import type { ProviderToast } from "./provider-toast";

/**
 * The ways in that leave the page for a provider, in the panel's order: each
 * control's label and mark, the operation a screen reader hears while its
 * start runs, the titles of its toast, and the start, which answers the trip
 * that hands the tab to the provider.
 */
const providers = {
  github: {
    label: "Continue with GitHub",
    mark: { icon: "github" },
    operation: "Connecting to GitHub",
    refused: "GitHub sign-in didn’t start",
    opensSoon: "GitHub sign-in opens soon",
    testID: "github-entry",
    start: async (returnTo: string): Promise<PageTrip> => [
      "sign-in",
      await startGitHubSignIn(returnTo),
    ],
  },
  google: {
    label: "Continue with Google",
    mark: { brand: "google" },
    operation: "Connecting to Google",
    refused: "Google sign-in didn’t start",
    opensSoon: "Google sign-in opens soon",
    testID: "google-entry",
    start: async (returnTo: string): Promise<PageTrip> => [
      "google",
      await startGoogleSignIn(returnTo),
    ],
  },
} as const;

type Provider = keyof typeof providers;

/** What a way in that is not open yet points the reader to. */
const emailInstead = "Continue with your email address.";

/**
 * What the toast says about one provider's refused start. A way in that is not
 * open yet is a polite notice, which closes after the stack's five seconds.
 * Any other refusal is an alert whose description is the refusal's own cause,
 * such as a rate limit's retry sentence, and it stays until the reader closes
 * it or presses a sign-in control.
 */
function providerMessage(provider: Provider, error: ApiError): ToastOptions {
  const { refused, opensSoon } = providers[provider];
  return error.reason === "operation-unavailable"
    ? { tone: "info", title: opensSoon, description: emailInstead }
    : {
        tone: "error",
        title: refused,
        description: formError(error, {}).message,
        duration: null,
      };
}

/**
 * One provider's control with its own write. While the start runs, the
 * control is busy with its working word until the page leaves. A refusal is
 * the toast's to say, so the control comes back at rest with its own label,
 * keeps its focus, and stands beside no cause, way back or reference. A later
 * press of any sign-in control calls the start off, so only the latest press
 * leaves or reports.
 */
function ProviderAction({
  provider,
  returnTo,
  toast,
}: {
  provider: Provider;
  returnTo: string;
  toast: ProviderToast;
}) {
  const write = useWrite(nothingToDo, alwaysSendable);
  const { label, mark, operation, testID, start } = providers[provider];
  const { report, press: pressed } = toast;
  // Whether this control's last press is still the latest of the screen.
  const latest = useRef<() => boolean>(() => false);
  // Each refusal is a new error, so each is reported once.
  useEffect(() => {
    if (write.error !== undefined && latest.current())
      report(providerMessage(provider, write.error));
  }, [write.error, provider, report]);
  const press = useCallback(() => {
    const mine = pressed(write.callOff);
    latest.current = mine;
    void write.run(async () => {
      const trip = await start(returnTo);
      if (mine()) write.leave(...trip);
    });
  }, [pressed, write, start, returnTo]);
  return (
    <Action
      label={write.label(label, "Connecting…", label)}
      tone="secondary"
      {...mark}
      block
      write={write}
      operation={operation}
      onPress={press}
      testID={testID}
    />
  );
}

/**
 * Continue with GitHub, then Continue with Google directly under it: both
 * full width in the same secondary tone, with the actions' gap between them.
 */
export function ProviderActions({
  returnTo,
  toast,
}: {
  returnTo: string;
  toast: ProviderToast;
}) {
  return (
    <div className="fo-account-actions">
      <ProviderAction provider="github" returnTo={returnTo} toast={toast} />
      <ProviderAction provider="google" returnTo={returnTo} toast={toast} />
    </div>
  );
}

/** The same two controls in their waiting form, while sign in waits. */
export function ProviderPlaceholders() {
  return (
    <div className="fo-account-actions">
      {Object.values(providers).map(({ label, mark }) => (
        <Action
          key={label}
          label={label}
          tone="secondary"
          {...mark}
          block
          disabled
        />
      ))}
    </div>
  );
}
