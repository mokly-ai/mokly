import type { Viewport } from "@mokly/mokly";

import { TeamPlan } from "./billing-plans";
import type { LimitWrite } from "./billing-pool";
import { SettingsSurface } from "./surface";

/**
 * Save limit's write on Team, read by its owner. While it runs, the control
 * keeps its place and reads Saving… with the busy spinner, and screen readers
 * hear the operation. When Mokly refuses it, the cause stands above the
 * control, which reads Try again, and the request's reference sits beneath.
 * The limit that the owner typed stays in its field, and Manage billing,
 * which sent nothing, keeps its own label.
 */
function LimitWriteScreen({
  viewport,
  write,
  screen,
}: {
  viewport: Viewport;
  write: LimitWrite;
  screen: string;
}) {
  return (
    <SettingsSurface
      pane="billing"
      state="default"
      screen={screen}
      viewport={viewport}
      title="Billing"
    >
      <TeamPlan plan="team" role="owner" limit={write} />
    </SettingsSurface>
  );
}

/** Save limit while its write runs. */
// status: "ahead" (agent sessions)
export function SettingsBillingLimitSavingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <LimitWriteScreen
      viewport={viewport}
      write="saving"
      screen="product/settings/billing/limit-saving"
    />
  );
}

/** Save limit refused while Mokly was busy. */
// status: "ahead" (agent sessions)
export function SettingsBillingLimitRefusedScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <LimitWriteScreen
      viewport={viewport}
      write="refused"
      screen="product/settings/billing/limit-refused"
    />
  );
}
