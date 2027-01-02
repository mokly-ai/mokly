import { WriteFailure } from "../../entries/status/write-failure.mockup";
import {
  billing,
  causes,
  failureReference,
} from "../../fixtures/product-states";

import { stripeGlyph } from "./host";
import type { Host } from "./host";
import { Action } from "./page-parts";

/**
 * What an owner's Upgrade shows beside its rest: its write while it opens
 * Stripe's Checkout, the refusal that Mokly answered while it was busy, or,
 * where the deployment has no billing to start Checkout with, the notice that
 * billing opens soon, which needs no press.
 */
export type UpgradePress = "opening" | "refused" | "opens-soon";

/**
 * An owner's way to Team on a plan line. The setup forms, the Project pane's
 * visibility question, the Workspace pane, the viewer's Team card and build
 * card, and the Agent tab's Team card all draw this one control, as the
 * application draws its one Upgrade. Upgrade starts Stripe's Checkout in one
 * press, as the Billing pane's Upgrade to Team does, and the tab leaves for
 * Stripe from the page that drew it. The catalogue cannot draw Stripe, so
 * Upgrade leads to what the owner sees next, `landing`: the Checkout landing
 * over that page, where Billing confirms the plan. In the desktop app's
 * window, Upgrade carries the external glyph and opens Checkout in the
 * browser, and the window stays on the page, so there `landing` is that page
 * once the plan reads Team.
 *
 * While its write runs, the control keeps its place and reads Opening… with
 * the busy spinner until the page leaves, and screen readers hear Opening
 * checkout. A start that Mokly refused while it was busy says so above the
 * control, which reads the way back and leads where Upgrade leads, because
 * the same request can succeed, and the reference stays beneath it. Where the
 * deployment has no billing, nothing failed and no retry helps: the notice
 * that billing opens soon stands where a cause would before any press, with
 * no reference,
 * and Upgrade keeps its label and waits disabled, because no press can
 * succeed. `instance` names the control on its surface, and the refusal's
 * fragment takes the same name.
 */
export function CheckoutUpgrade({
  instance,
  landing,
  press,
  host = "browser",
  tone = "secondary",
  size,
}: {
  instance: string;
  landing: string;
  /** The press or the notice that the control shows, or none at rest. */
  press?: UpgradePress;
  /** Where the page that draws the control runs. */
  host?: Host;
  tone?: "primary" | "secondary";
  size: "sm" | "md";
}) {
  if (press === "opening")
    return (
      <Action
        label="Opening…"
        instance={instance}
        tone={tone}
        size={size}
        busy="Opening checkout"
      />
    );
  const control = (
    <Action
      label={press === "refused" ? "Try again" : "Upgrade"}
      instance={instance}
      to={landing}
      tone={tone}
      size={size}
      icon={stripeGlyph(host)}
      disabled={press === "opens-soon"}
    />
  );
  if (press === "refused")
    return (
      <WriteFailure
        moklyInstance={instance + "-failure"}
        cause={causes.busy}
        reference={failureReference}
        control={control}
      />
    );
  if (press === "opens-soon")
    return (
      <>
        <p className="fo-notice" role="status">
          {billing.copy.opensSoon}
        </p>
        {control}
      </>
    );
  return control;
}
