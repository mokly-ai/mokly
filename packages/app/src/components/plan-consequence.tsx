import type { ReactNode } from "react";

import { askAnOwnerToUpgrade } from "../api/labels";

import type { ActionTone } from "./action";
import { CheckoutUpgrade } from "./checkout-upgrade";
import type { CheckoutStart } from "./checkout-upgrade";

/** The role-dependent pieces a surface places in its own composition. */
export interface PlanConsequenceParts {
  /** The owner's Upgrade, which starts Checkout. */
  action: ReactNode | undefined;
  /** What everyone else can do instead. */
  message: string | undefined;
}

/**
 * One plan consequence and its role rule: an owner gets Upgrade, which starts
 * Stripe's Checkout from the page it is pressed on, while every other reader
 * is told to ask one. A surface may place those shared pieces in its own
 * established composition without rewriting the policy or its copy.
 */
export function PlanConsequence({
  sentence,
  canUpgrade,
  checkout,
  tone,
  size = "sm",
  testID,
  children,
}: {
  sentence?: string;
  canUpgrade: boolean;
  /** The workspace whose Checkout an owner's Upgrade starts, and the page. */
  checkout: CheckoutStart;
  tone?: ActionTone;
  size?: "sm" | "md" | "lg";
  testID?: string;
  children?: (parts: PlanConsequenceParts) => ReactNode;
}) {
  const action = canUpgrade ? (
    <CheckoutUpgrade
      checkout={checkout}
      tone={tone}
      size={size}
      testID={testID}
    />
  ) : undefined;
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
