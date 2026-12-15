import { WriteFailure } from "../../../entries/design/write-failure.mockup";
import { sample } from "../../../fixtures/product";
import { billing, failureReference } from "../../../fixtures/product-states";
import {
  type Visibility,
  visibilityLines,
} from "../../../fixtures/project-visibility";
import { CheckoutUpgrade } from "../checkout-upgrade";
import { Action } from "../page-parts";

import { paneBilling } from "./billing-destinations";
import { SettingsModal } from "./settings-modal";

/**
 * The visibility question over the Project pane. While its write runs, the
 * control that sent it is busy with its working word, the other decision
 * waits disabled, and screen readers hear the operation with the project's
 * name. A plan refusal stays inside this modal through the shared
 * write-failure composition, beside the control that made the request and
 * the role-specific way on: an owner's Upgrade, which starts Stripe's
 * Checkout from the pane and leads to the Checkout landing over its page, or
 * the sentence that asks an owner.
 */
export function VisibilityModal({
  next,
  working = false,
  planRefused = false,
  role = "owner",
}: {
  /** The visibility that the question asks for. */
  next: Visibility;
  /** The change's own write is running. */
  working?: boolean;
  /** The free plan refused to make the project private. */
  planRefused?: boolean;
  role?: "owner" | "admin";
}) {
  const makingPrivate = next === "private";
  const controls = (
    <div className="review-inline">
      <Action
        label={
          working
            ? makingPrivate
              ? "Making private…"
              : "Making public…"
            : makingPrivate
              ? "Make private"
              : "Make public"
        }
        tone="primary"
        size="md"
        busy={working ? "Making " + sample.project + " " + next : undefined}
      />
      <Action
        label={makingPrivate ? "Keep public" : "Keep private"}
        tone="quiet"
        size="md"
        to="product/settings/project"
        disabled={working}
      />
      {planRefused && role === "owner" && (
        <CheckoutUpgrade
          instance="project-upgrade"
          landing={paneBilling("project")}
          size="md"
        />
      )}
    </div>
  );
  return (
    <SettingsModal
      title={"Make " + sample.project + " " + next + "?"}
      instance="project-visibility"
    >
      <span className="fo-note-detail">{visibilityLines[next]}</span>
      {planRefused ? (
        <WriteFailure
          moklyInstance="project-plan-failure"
          cause={billing.copy.privateVisibility}
          reference={failureReference}
          control={
            <>
              {controls}
              {role === "admin" && (
                <p className="fo-copy">{billing.copy.askOwner}</p>
              )}
            </>
          }
        />
      ) : (
        controls
      )}
    </SettingsModal>
  );
}
