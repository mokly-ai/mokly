import type { Viewport } from "@mokly/mokly";

import { billing } from "../../../fixtures/product-states";

import { paneBilling, paneBillingBack } from "./billing-destinations";
import type { UpgradePane } from "./billing-destinations";
import { TeamPlanWait } from "./billing-plans";
import { SettingsSurface } from "./surface";

/**
 * The Checkout landing that a settings pane's Upgrade returns to, for an
 * owner on the free plan. Upgrade left for Stripe's Checkout from the pane,
 * so the landing confirms the plan: Confirming your subscription… in the
 * plan's place, and nothing to press until a read reports Team. On a wide
 * surface the settings dialog opens on Billing over the page that it was
 * opened over, drawn as the blank stage of the viewer, and Close returns to
 * that page. On a compact surface the full-screen Billing route confirms the
 * plan in the pane's place, and the bar's way back returns to the pane, named
 * by its title, in place of the settings index. The pane decides the way
 * back, so the landing cannot return to a pane that the owner did not leave.
 */
function PaneLanding({
  pane,
  viewport,
}: {
  pane: UpgradePane;
  viewport: Viewport;
}) {
  return (
    <SettingsSurface
      pane="billing"
      state="default"
      viewport={viewport}
      title="Billing"
      screen={paneBilling(pane)}
      back={paneBillingBack(pane)}
    >
      <TeamPlanWait label={billing.copy.confirming} />
    </SettingsSurface>
  );
}

/** The Checkout landing that the Project pane's visibility question leads to. */
export function SettingsBillingConfirmingProjectScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <PaneLanding pane="project" viewport={viewport} />;
}

/** The Checkout landing that the Workspace pane's plan line leads to. */
export function SettingsBillingConfirmingWorkspaceScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <PaneLanding pane="workspace" viewport={viewport} />;
}
