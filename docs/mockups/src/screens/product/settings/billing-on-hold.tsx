import type { Viewport } from "@mokly/mokly";

import type { Role } from "./billing-plans";
import { TeamPlan } from "./billing-plans";
import type { OverageUnavailable } from "./billing-pool";
import { SettingsSurface } from "./surface";

/** The page of the Team workspaces whose overage is on hold. */
const page = "product/settings/billing/on-hold";

/**
 * A subscribed Team workspace whose period accepts no overage: the plan
 * renews on its day, its Mokly credits are used up, no overage is spent, and
 * one line under the overage limit says why the turns on Mokly credits wait.
 * An owner keeps the limit's field and Save limit, which saves a limit for
 * later.
 */
function OnHoldScreen({
  viewport,
  hold,
  role = "owner",
  screen,
}: {
  viewport: Viewport;
  hold: OverageUnavailable;
  role?: Role;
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
      <TeamPlan plan="team" role={role} pool="on-hold" hold={hold} />
    </SettingsSurface>
  );
}

/**
 * The subscription has no confirmed metered item, read by an owner. The
 * owner cannot fix it, so the pane offers nothing new for it.
 */
export function SettingsBillingOnHoldScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <OnHoldScreen
      viewport={viewport}
      hold="metered-item-unconfirmed"
      screen={page}
    />
  );
}

/** The same workspace read by an admin: the line stands under the limit fact. */
export function SettingsBillingOnHoldAdminScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <OnHoldScreen
      viewport={viewport}
      hold="metered-item-unconfirmed"
      role="admin"
      screen={page + "/admin"}
    />
  );
}

/**
 * A live Team subscription whose period start Mokly has not read, read by an
 * owner: the plan shows the day it renews, and the pool resets on that day,
 * but Mokly cannot confirm the billing period that overage needs.
 */
export function SettingsBillingOnHoldNoPeriodScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <OnHoldScreen
      viewport={viewport}
      hold="no-billing-period"
      screen={page + "/no-billing-period"}
    />
  );
}

/** Mokly could not verify its overage price, read by an owner. */
export function SettingsBillingOnHoldPriceScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <OnHoldScreen
      viewport={viewport}
      hold="price-unverified"
      screen={page + "/price-unverified"}
    />
  );
}

/**
 * An owner started to delete the workspace and the deletion failed, read by
 * an owner: the workspace and its subscription stay, and overage stays
 * stopped.
 */
export function SettingsBillingOnHoldDeletionScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <OnHoldScreen
      viewport={viewport}
      hold="deletion-started"
      screen={page + "/deletion-started"}
    />
  );
}
