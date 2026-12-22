/**
 * The Team card of a private project on the free plan, which a branch and a
 * pull request with no ready publication show. It has a second form for a
 * reader who cannot take its action, with the switcher as that reader's one
 * control.
 */

import { billing } from "../../../fixtures/product-states";
import { CheckoutUpgrade } from "../checkout-upgrade";
import { Action, StateMessage } from "../page-parts";

import { viewerBilling } from "./billing-destinations";
import type { UpgradePage } from "./billing-destinations";
import { StageCard } from "./stage-card";

/**
 * A private project on the free plan, which takes no new publication. An owner
 * is offered the way on, Upgrade, which starts Stripe's Checkout from the page
 * that the card is on and leads to the Checkout landing over that page; the
 * branch beside it may still hold one this project kept, so the switcher
 * stays where every other unpublished stage keeps it.
 */
export function StagePlanRequired({
  page,
}: {
  /** The page that the card is on: a branch's or a pull request's. */
  page: Extract<UpgradePage, "branch" | "pull-request">;
}) {
  return (
    <StageCard>
      <StateMessage
        title="Publishing to private projects is on Team"
        icon="private"
        action={
          <div className="review-inline fo-state-pair">
            <CheckoutUpgrade
              instance="stage-upgrade"
              landing={viewerBilling(page)}
              tone="primary"
              size="md"
            />
            <Action
              instance="stage-plan-choose-publication"
              label="Choose another branch"
              to="app/viewer/menus/switcher"
              tone="secondary"
              size="md"
            />
          </div>
        }
      />
    </StageCard>
  );
}

/**
 * The same project read by someone who cannot start Checkout. Upgrading is
 * not their action, so the card says what they can do instead and offers the
 * switcher.
 */
export function StagePlanRequiredReader() {
  return (
    <StageCard>
      <StateMessage
        title="Publishing to private projects is on Team"
        icon="private"
        action={
          <Action
            instance="stage-plan-reader-choose-publication"
            label="Choose another branch"
            to="app/viewer/menus/switcher"
            tone="primary"
            size="md"
          />
        }
      >
        {billing.copy.askOwner}
      </StateMessage>
    </StageCard>
  );
}
