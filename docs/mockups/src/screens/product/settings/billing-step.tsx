import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { billing } from "../../../fixtures/product-states";
import { RepositoryStepBeneath } from "../account/choose-repository-private";
import { CliFormBeneath } from "../account/cli-form-private";
import {
  setupBilling,
  setupBillingBack,
  setupBillingClose,
} from "../setup-destinations";
import type { SetupForm } from "../setup-destinations";

import { TeamPlanWait } from "./billing-plans";
import { projectPanes } from "./panes";
import { SettingsSurface } from "./surface";

/** Each setup form as it lies beneath the Billing pane of its landing. */
const formBeneath = {
  repository: RepositoryStepBeneath,
  cli: CliFormBeneath,
} satisfies Record<SetupForm, () => ReactNode>;

/**
 * The Checkout landing that a setup form's Upgrade returns to, for an owner
 * who chose Private on the free plan. Upgrade left for Stripe's Checkout from
 * that form, so the landing confirms the plan over it: Confirming your
 * subscription… in the plan's place, and nothing to press until a read
 * reports Team. On a wide surface the settings dialog opens over the form,
 * which stays beneath it as the reader left it, still on the free plan, and
 * Close returns to it. A setup form names no project, so the rail has no
 * Project section. On a compact surface the full-screen Billing route confirms
 * the plan in the form's place, and the bar's way back returns to the form,
 * named by its title, in place of the settings index. The form decides the
 * page beneath, Close, the way back and the rail, so the landing cannot
 * confirm over one form and return to the other.
 */
function SetupLanding({
  form,
  viewport,
}: {
  form: SetupForm;
  viewport: Viewport;
}) {
  const Beneath = formBeneath[form];
  return (
    <SettingsSurface
      pane="billing"
      state="default"
      viewport={viewport}
      title="Billing"
      screen={setupBilling(form)}
      absent={projectPanes}
      beneath={<Beneath />}
      close={setupBillingClose(form)}
      back={setupBillingBack(form)}
    >
      <TeamPlanWait label={billing.copy.confirming} />
    </SettingsSurface>
  );
}

/** The Checkout landing that the repository step's Upgrade returns to. */
export function SettingsBillingRepositoryStepScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <SetupLanding form="repository" viewport={viewport} />;
}

/** The Checkout landing that the CLI form's Upgrade returns to. */
export function SettingsBillingCliFormScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <SetupLanding form="cli" viewport={viewport} />;
}
