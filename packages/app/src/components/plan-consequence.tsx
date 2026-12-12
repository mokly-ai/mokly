import type { ReactNode } from "react";

import { askAnOwnerToUpgrade } from "../api/labels";
import { PaneLink } from "../settings/pane-link";

import { Action } from "./action";
import type { ActionTone } from "./action";
import { CheckoutUpgrade } from "./checkout-upgrade";
import type { CheckoutStart } from "./checkout-upgrade";

/** The role-dependent pieces a surface places in its own composition. */
export interface PlanConsequenceParts {
  /** The owner's way into Billing, or straight to Checkout. */
  action: ReactNode | undefined;
  /** What everyone else can do instead. */
  message: string | undefined;
}

/**
 * Where an owner's action leads: the Billing pane by its address, the Billing
 * pane by the surface's own way of opening it, or Stripe's Checkout, which
 * Upgrade starts from the page it is pressed on.
 */
type BillingTarget =
  | { to: "billing"; onOpenBilling?: never; checkout?: never; testID?: never }
  | {
      to?: never;
      onOpenBilling: () => void;
      checkout?: never;
      testID?: string;
    }
  | {
      to?: never;
      onOpenBilling?: never;
      checkout: CheckoutStart;
      testID?: string;
    };

type PlanConsequenceProps = BillingTarget & {
  sentence?: string;
  canUpgrade: boolean;
  tone?: ActionTone;
  size?: "sm" | "md" | "lg";
  children?: (parts: PlanConsequenceParts) => ReactNode;
};

/**
 * One plan consequence and its role rule: an owner opens Billing, or starts
 * Checkout where the surface gives Upgrade, while every other reader is told
 * to ask one. A surface may place those shared pieces in its own established
 * composition without rewriting the policy or its copy.
 */
export function PlanConsequence({
  sentence,
  canUpgrade,
  tone,
  size = "sm",
  testID,
  to,
  onOpenBilling,
  checkout,
  children,
}: PlanConsequenceProps) {
  const action = !canUpgrade ? undefined : to === "billing" ? (
    <PaneLink label="Open billing" to="billing" tone={tone} size={size} />
  ) : checkout !== undefined ? (
    <CheckoutUpgrade
      checkout={checkout}
      tone={tone}
      size={size}
      testID={testID}
    />
  ) : (
    <Action
      label="Open billing"
      tone={tone}
      size={size}
      onPress={onOpenBilling}
      testID={testID}
    />
  );
  const message = canUpgrade ? undefined : askAnOwnerToUpgrade;
  const parts = { action, message };
  if (children) return children(parts);
  return (
    <div className="review-inline">
      {sentence && <p className="fo-copy">{sentence}</p>}
      {action}
      {message && <p className="fo-copy">{message}</p>}
    </div>
  );
}
