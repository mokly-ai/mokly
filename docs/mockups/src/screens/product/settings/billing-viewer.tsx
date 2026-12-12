import type { Viewport } from "@mokly/mokly";

import {
  viewerBilling,
  viewerBillingBack,
  viewerBillingClose,
} from "../viewer/billing-destinations";
import type { BillingOpener } from "../viewer/billing-destinations";

import { FreePlan } from "./billing-plans";
import { SettingsSurface } from "./surface";

/**
 * The Billing pane that a viewer card's Open billing opens for an owner of a
 * private project on the free plan: the free plan with Upgrade to Team. On a
 * wide surface the settings dialog opens over the viewer, which every
 * settings drawing draws as the blank stage, with the project's panes in its
 * rail, and Close returns to the card's page. On a compact surface the
 * full-screen Billing route replaces that page, and the bar's way back
 * returns to it, named by the project's name, in place of the settings index.
 * The page decides Close and the way back, so the pane cannot open over one
 * page and return to another.
 */
function ViewerBillingPane({
  opener,
  viewport,
}: {
  opener: BillingOpener;
  viewport: Viewport;
}) {
  return (
    <SettingsSurface
      pane="billing"
      state="empty"
      viewport={viewport}
      title="Billing"
      screen={viewerBilling(opener)}
      close={viewerBillingClose(opener)}
      back={viewerBillingBack(opener)}
    >
      <FreePlan role="owner" />
    </SettingsSurface>
  );
}

/** The Billing pane that a branch's Team card opens. */
export function SettingsBillingViewerScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ViewerBillingPane opener="branch" viewport={viewport} />;
}

/** The Billing pane that a pull request's Team card opens. */
export function SettingsBillingPullRequestScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ViewerBillingPane opener="pull-request" viewport={viewport} />;
}

/** The Billing pane that the card of a build the plan refused opens. */
export function SettingsBillingBuildScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ViewerBillingPane opener="build" viewport={viewport} />;
}
