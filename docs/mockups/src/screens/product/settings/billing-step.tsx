import type { Viewport } from "@mokly/mokly";

import { RepositoryStepBeneath } from "../account/choose-repository-screen";

import { FreePlan } from "./billing-plans";
import { projectPanes } from "./panes";
import { SettingsSurface } from "./surface";

/**
 * The Billing pane that the repository step's Open billing opens for an owner
 * who chose Private on the free plan: the free plan with Upgrade to Team. On a
 * wide surface the settings dialog opens over the step, which stays beneath it
 * as the reader left it, and Close returns to it. The step names no project,
 * so the rail has no Project section. On a compact surface the full-screen
 * Billing route replaces the step, as every pane's route does.
 */
export function SettingsBillingRepositoryStepScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <SettingsSurface
      pane="billing"
      state="empty"
      viewport={viewport}
      title="Billing"
      screen="product/settings/billing/repository-step"
      absent={projectPanes}
      beneath={<RepositoryStepBeneath />}
      close="product/account/choose-repository/private"
    >
      <FreePlan role="owner" />
    </SettingsSurface>
  );
}
