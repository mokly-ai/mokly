import type { Viewport } from "@mokly/mokly";

import { billing } from "../../../fixtures/product-states";
import {
  viewerBilling,
  viewerBillingBack,
  viewerBillingClose,
} from "../viewer/billing-destinations";
import type { UpgradePage } from "../viewer/billing-destinations";

import { TeamPlanWait } from "./billing-plans";
import { SettingsSurface } from "./surface";

/**
 * The Checkout landing that a viewer page's Upgrade returns to, for an owner
 * of a private project on the free plan. Upgrade left for Stripe's Checkout
 * from that page, so the landing confirms the plan over it: Confirming your
 * subscription… in the plan's place, and nothing to press until a read
 * reports Team. On a wide surface the settings dialog opens over the viewer,
 * which every settings drawing draws as the blank stage, with the project's
 * panes in its rail, and Close returns to the page. On a compact surface the
 * full-screen Billing route confirms the plan in the page's place, and the
 * bar's way back returns to the page, named by the project's name, in place
 * of the settings index. The page decides Close and the way back, so the
 * landing cannot confirm over one page and return to another.
 */
function ViewerLanding({
  page,
  viewport,
}: {
  page: UpgradePage;
  viewport: Viewport;
}) {
  return (
    <SettingsSurface
      pane="billing"
      state="default"
      viewport={viewport}
      title="Billing"
      screen={viewerBilling(page)}
      close={viewerBillingClose(page)}
      back={viewerBillingBack(page)}
    >
      <TeamPlanWait label={billing.copy.confirming} />
    </SettingsSurface>
  );
}

/** The Checkout landing that a branch's Team card leads to. */
export function SettingsBillingViewerScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ViewerLanding page="branch" viewport={viewport} />;
}

/** The Checkout landing that a pull request's Team card leads to. */
export function SettingsBillingPullRequestScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ViewerLanding page="pull-request" viewport={viewport} />;
}

/** The Checkout landing that the card of a build the plan refused leads to. */
export function SettingsBillingBuildScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ViewerLanding page="build" viewport={viewport} />;
}

/** The Checkout landing that the Agent tab's Team card leads to. */
export function SettingsBillingAgentScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ViewerLanding page="agent" viewport={viewport} />;
}
