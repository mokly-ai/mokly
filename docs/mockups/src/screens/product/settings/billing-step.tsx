import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { RepositoryStepBeneath } from "../account/choose-repository-screen";
import { CliFormBeneath } from "../account/cli-form-screen";
import {
  setupBilling,
  setupBillingBack,
  setupBillingClose,
} from "../setup-destinations";
import type { SetupForm } from "../setup-destinations";

import { FreePlan } from "./billing-plans";
import { projectPanes } from "./panes";
import { SettingsSurface } from "./surface";

/** Each setup form as it lies beneath the Billing pane that it opened. */
const formBeneath = {
  repository: RepositoryStepBeneath,
  cli: CliFormBeneath,
} satisfies Record<SetupForm, () => ReactNode>;

/**
 * The Billing pane that a setup form's Open billing opens for an owner who
 * chose Private on the free plan: the free plan with Upgrade to Team. On a
 * wide surface the settings dialog opens over that form, which stays beneath
 * it as the reader left it, and Close returns to it. A setup form names no
 * project, so the rail has no Project section. On a compact surface the
 * full-screen Billing route replaces the form, as every pane's route does,
 * and the bar's way back returns to the form, named by its title, in place of
 * the settings index. The form decides the page beneath, Close, the way back
 * and the rail, so the pane cannot open over one form and return to the other.
 */
function SetupBillingPane({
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
      state="empty"
      viewport={viewport}
      title="Billing"
      screen={setupBilling(form)}
      absent={projectPanes}
      beneath={<Beneath />}
      close={setupBillingClose(form)}
      back={setupBillingBack(form)}
    >
      <FreePlan role="owner" />
    </SettingsSurface>
  );
}

/** The Billing pane that the repository step's Open billing opens. */
export function SettingsBillingRepositoryStepScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <SetupBillingPane form="repository" viewport={viewport} />;
}

/** The Billing pane that the CLI form's Open billing opens. */
export function SettingsBillingCliFormScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <SetupBillingPane form="cli" viewport={viewport} />;
}
