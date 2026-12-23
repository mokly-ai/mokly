import { MockLink } from "@mokly/mokly";

import { Button } from "../../../entries/forms/button.mockup";
import { Toast } from "../../../entries/status/toast.mockup";
import { causes, providerMessages } from "../../../fixtures/product-states";
import { Action } from "../page-parts";

import type { EntrySituation } from "./entry-layout";

/** The ways in that leave the page for a provider, in the panel's order. */
const providers = {
  github: { name: "GitHub", mark: { icon: "github" } },
  google: { name: "Google", mark: { brand: "google" } },
} as const;

type Provider = keyof typeof providers;

/**
 * One provider's control in one situation. Only its own write changes it:
 * while that write runs, the control carries the wait until the page leaves.
 * After a refused start, or an answer that the way in is not open yet, the
 * control is back at rest with its own label, because the toast says what
 * happened. A situation that names another provider, or the email form, asks
 * nothing of this control, so it is at rest too.
 */
function ProviderControl({
  provider,
  situation,
}: {
  provider: Provider;
  situation: EntrySituation;
}) {
  const { name, mark } = providers[provider];
  const instance = "account-" + provider;
  if (situation === provider + "-connecting")
    // Connecting is a write that leaves the page for the provider, so the
    // control carries the wait until the page leaves and the form inserts
    // nothing.
    return (
      <Action
        instance={instance}
        label="Connecting…"
        tone="secondary"
        {...mark}
        block
        busy={"Connecting to " + name}
      />
    );
  const control = (
    <Button
      moklyInstance={instance}
      label={"Continue with " + name}
      tone="secondary"
      {...mark}
      block
    />
  );
  // A drawing never offers what its own toast refuses, so the way in that is
  // not open yet opens nothing; the running screen is a button in every
  // situation.
  if (situation === provider + "-opens-soon") return control;
  return (
    <MockLink asChild to="app/account/create-workspace">
      {control}
    </MockLink>
  );
}

/**
 * Continue with GitHub, then Continue with Google directly under it: both
 * full width in the same secondary tone, with the actions' gap between them.
 */
export function EntryProviders({ situation }: { situation: EntrySituation }) {
  return (
    <div className="fo-account-actions">
      <ProviderControl provider="github" situation={situation} />
      <ProviderControl provider="google" situation={situation} />
    </div>
  );
}

/**
 * What the screen's toast says about a provider's way in, or nothing in a
 * situation that has no such message. A refused start is an alert whose
 * description is the refusal's own cause. A way in that is not open yet is a
 * polite notice that points to the email form.
 */
export function ProviderToast({ situation }: { situation: EntrySituation }) {
  for (const provider of ["github", "google"] as const) {
    const messages = providerMessages[provider];
    if (situation === provider + "-refused")
      return (
        <Toast
          moklyInstance="account-provider-toast"
          tone="error"
          title={messages.refused}
          description={causes.busy}
        />
      );
    if (situation === provider + "-opens-soon")
      return (
        <Toast
          moklyInstance="account-provider-toast"
          tone="info"
          title={messages.opensSoon}
          description={providerMessages.emailInstead}
        />
      );
  }
  return null;
}
