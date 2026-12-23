import { MockLink } from "@mokly/mokly";

import { Button } from "../../../entries/forms/button.mockup";
import { WriteFailure } from "../../../entries/status/write-failure.mockup";
import {
  causes,
  failureReference,
  notices,
} from "../../../fixtures/product-states";
import { Action } from "../page-parts";

import type { EntrySituation } from "./entry-layout";

/** The ways in that leave the page for a provider, in the panel's order. */
const providers = {
  github: {
    name: "GitHub",
    mark: { icon: "github" },
    opensSoon: notices.githubOpensSoon,
  },
  google: {
    name: "Google",
    mark: { brand: "google" },
    opensSoon: notices.googleOpensSoon,
  },
} as const;

type Provider = keyof typeof providers;

/**
 * One provider's control in one situation. A situation that names another
 * provider, or the email form, asks nothing of this control, so it is at rest.
 */
function ProviderControl({
  provider,
  situation,
}: {
  provider: Provider;
  situation: EntrySituation;
}) {
  const { name, mark, opensSoon } = providers[provider];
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
  const refused = situation === provider + "-refused";
  // Connecting is a write of its own, so its refusal is reported here and
  // never through another control: this one becomes the way back, and the
  // others keep their resting labels.
  const control = (
    <Button
      moklyInstance={instance}
      label={refused ? "Try again" : "Continue with " + name}
      tone="secondary"
      {...mark}
      block
    />
  );
  if (refused)
    return (
      <WriteFailure
        moklyInstance={instance + "-failure"}
        cause={causes.busy}
        reference={failureReference}
        control={control}
      />
    );
  if (situation === provider + "-opens-soon")
    return (
      <>
        {/* Everything said about a control is said beside it, so this sits
            where a cause for this control would. Nothing failed, there is no
            request to send again and no reference worth reporting, so it is a
            notice rather than a refused write: flush, and polite. A drawing
            never offers what its own copy refuses, so the control opens
            nothing; the running screen is a button in every situation. */}
        <section className="fo-notice" role="status">
          {opensSoon}
        </section>
        {control}
      </>
    );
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
