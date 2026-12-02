import type { Viewport } from "@mokly/mokly";

import { TeamPlan } from "./billing-plans";
import { SettingsSurface } from "./surface";

/**
 * Team past its Mokly credits for the month, read by its owner: the agent
 * pool under the plan shows the credits used up and the overage that the
 * month runs on, up to the limit that the owner set.
 */
// status: "ahead" (agent sessions)
export function SettingsBillingOverageScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <SettingsSurface
      pane="billing"
      state="default"
      screen="product/settings/billing/overage"
      viewport={viewport}
      title="Billing"
    >
      <TeamPlan plan="team" role="owner" pool="overage" />
    </SettingsSurface>
  );
}

/**
 * The same workspace once its overage reached the limit that the owner set:
 * the overage fact says so, and the owner's limit field stays the way to
 * raise it.
 */
// status: "ahead" (agent sessions)
export function SettingsBillingOverageLimitScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <SettingsSurface
      pane="billing"
      state="default"
      screen="product/settings/billing/overage/limit"
      viewport={viewport}
      title="Billing"
    >
      <TeamPlan plan="team" role="owner" pool="limit" />
    </SettingsSurface>
  );
}
