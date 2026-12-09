import { Segmented } from "../../../entries/design/segmented.mockup";
import { WriteFailure } from "../../../entries/design/write-failure.mockup";
import type { Visibility } from "../../../fixtures/product-states";
import {
  billing,
  causes,
  failureReference,
  visibilityLines,
} from "../../../fixtures/product-states";
import type { Host } from "../host";
import { stripeGlyph } from "../host";
import { Action } from "../page-parts";
import { setupBilling } from "../setup-destinations";
import type { SetupForm } from "../setup-destinations";

/** The workspace's plan, which decides where the choice starts. */
export type Plan = "free" | "team";

/** Who reads the step: only an owner starts Checkout. */
export type SetupRole = "owner" | "member";

/**
 * What the owner's Upgrade shows after a press: its write while it opens
 * Stripe's Checkout, the refusal that Mokly answered while it was busy, or,
 * where the deployment has no billing to start Checkout with, the notice that
 * billing opens soon. An Upgrade that nobody pressed is at rest.
 */
export type UpgradePress = "opening" | "refused" | "opens-soon";

/** The visibilities, in the order the choice offers them. */
const options = [
  { label: "Public", value: "public" },
  { label: "Private", value: "private" },
] satisfies { label: string; value: Visibility }[];

/** What a setup form's choice holds, on which plan and for which reader. */
export interface VisibilitySetting {
  visibility: Visibility;
  plan: Plan;
  role: SetupRole;
  /** The owner's Upgrade after a press, in a drawing that shows one. */
  upgrade?: UpgradePress;
}

/** The plan's default: private on Team, public on Free. */
export function planDefault(plan: Plan): Visibility {
  return plan === "team" ? "private" : "public";
}

/**
 * The account steps' workspace: new, so on the free plan, read by the owner
 * who created it, with the choice at the plan's default.
 */
export const freeDefault: VisibilitySetting = {
  visibility: planDefault("free"),
  plan: "free",
  role: "owner",
};

/** The same owner after choosing Private, which is on Team. */
export const ownerChosePrivate: VisibilitySetting = {
  ...freeDefault,
  visibility: "private",
};

/** Whether the plan keeps Create project disabled for this choice. */
export function planGates(plan: Plan, visibility: Visibility): boolean {
  return plan === "free" && visibility === "private";
}

/**
 * The owner's way to Team. Upgrade starts Stripe's Checkout in one press, as
 * the Billing pane's Upgrade to Team does, and the tab leaves for Stripe. The
 * catalogue cannot draw Stripe, so Upgrade leads to what the owner sees next:
 * the Checkout landing over the same form, where Billing confirms the plan.
 * In the desktop app's window, Upgrade carries the external glyph and leads to
 * no drawing, because Checkout opens in the browser and the window stays on
 * the form.
 *
 * While its write runs, the control keeps its place and reads Opening… with
 * the busy spinner until the page leaves, and screen readers hear Opening
 * checkout. A start that Mokly refused while it was busy says so above the
 * control, which reads the way back and leads where Upgrade leads, because
 * the same request can succeed, and the reference stays beneath it. Where the
 * deployment has no billing, nothing failed and no retry helps: the notice
 * that billing opens soon stands where the cause would, with no reference,
 * and Upgrade keeps its label and leads nowhere, because a drawing never
 * offers what its own copy refuses.
 */
function Upgrade({
  form,
  press,
  host,
}: {
  form: SetupForm;
  press: UpgradePress | undefined;
  host: Host;
}) {
  if (press === "opening")
    return (
      <Action
        label="Opening…"
        instance="setup-upgrade"
        size="sm"
        busy="Opening checkout"
      />
    );
  const leads = host === "browser" && press !== "opens-soon";
  const control = (
    <Action
      label={press === "refused" ? "Try again" : "Upgrade"}
      instance="setup-upgrade"
      to={leads ? setupBilling(form) : undefined}
      icon={stripeGlyph(host)}
      size="sm"
    />
  );
  if (press === "refused")
    return (
      <WriteFailure
        moklyInstance="setup-upgrade-failure"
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

/**
 * Who can open the new project's publications, chosen above Create project
 * on the repository step and on the CLI form alike. The choice starts at the
 * plan's default, and the line under it says who can open the publications,
 * in the visibility modal's words. Private is on Team, so on the free plan the
 * plan consequence follows it: the sentence and an owner's Upgrade, which
 * starts Checkout from the form that draws the choice, or for everyone else
 * the sentence and the one thing they can do. While the workspace is read, or
 * while Create project's write runs, the choice draws itself disabled at the
 * value it holds: the free plan's default while it waits, and what was sent
 * while it writes. Upgrade's own write holds only its control busy.
 */
export function VisibilityChoice({
  setting,
  form,
  disabled = false,
  host = "browser",
}: {
  setting: VisibilitySetting;
  /** The setup form that draws the choice, which Checkout returns to. */
  form: SetupForm;
  disabled?: boolean;
  /** Where the form runs: a browser tab or the desktop app's window. */
  host?: Host;
}) {
  const { visibility, plan, role, upgrade } = setting;
  return (
    <div className="fo-account-selector">
      <Segmented
        moklyInstance="project-visibility"
        label="Visibility"
        field
        helper={visibilityLines[visibility]}
        value={visibility}
        options={options}
        {...(disabled ? { disabled: true } : {})}
      />
      {planGates(plan, visibility) && (
        <div className="review-inline">
          <p className="fo-copy">{billing.copy.privateVisibility}</p>
          {role === "owner" ? (
            <Upgrade form={form} press={upgrade} host={host} />
          ) : (
            <p className="fo-copy">{billing.copy.askOwner}</p>
          )}
        </div>
      )}
    </div>
  );
}
