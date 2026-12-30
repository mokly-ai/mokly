import { useCallback, useEffect, useRef, useState } from "react";

import { asApiError, unexpectedError } from "../../api/errors";
import type { ApiError } from "../../api/errors";
import type { Billing } from "../../api/types";
import { readBilling } from "../../data/billing";

import type { Landing } from "./billing-stripe";
import { readUntilTeam } from "./billing-watch";

/** A successful Checkout return while its webhook catches up. */
export type Confirmation =
  { state: "confirming" | "delayed" } | { state: "error"; error: ApiError };

/** The confirmation of one Checkout return, and the ways to go on with it. */
export interface CheckoutConfirmation {
  /** What the return waits for, or nothing once a read reported Team. */
  confirmation: Confirmation | undefined;
  /** Start the bounded wait again, after a failed read ended it. */
  retry: () => void;
  /** Read the plan once, from the delayed state, which a failure keeps. */
  check: () => Promise<void>;
}

/**
 * The confirmation of the plan after a success landing of the Billing pane.
 *
 * The return from Checkout never writes the plan, only the webhook does, so
 * the pane says what it is doing and asks again until a read reports Team or
 * the bounded wait ends. The return stays open until a read reports Team: a
 * Free read, a failed read and the end of the wait keep the landing on the
 * address, so each later mount of the pane, such as after a reload, a change
 * of width or a visit to another pane, confirms again and never offers Upgrade
 * to Team. Then, and at once for a cancelled landing, `clearLanding` takes the
 * landing off the address.
 */
export function useCheckoutConfirmation({
  workspaceId,
  landing,
  accept,
  clearLanding,
}: {
  workspaceId: string;
  landing: Landing | undefined;
  /** Takes each billing read that the confirmation makes. */
  accept: (value: Billing) => void;
  clearLanding: () => void;
}): CheckoutConfirmation {
  const [held, setHeld] = useState<
    { workspaceId: string; confirmation: Confirmation } | undefined
  >(
    landing === "success"
      ? { workspaceId, confirmation: { state: "confirming" } }
      : undefined,
  );
  const confirmation =
    held?.workspaceId === workspaceId ? held.confirmation : undefined;
  const hold = useCallback(
    (next: Confirmation) => setHeld({ workspaceId, confirmation: next }),
    [workspaceId],
  );
  const settle = useCallback(
    (team: boolean) => {
      if (!team) {
        hold({ state: "delayed" });
        return;
      }
      setHeld(undefined);
      clearLanding();
    },
    [clearLanding, hold],
  );

  useEffect(() => {
    if (landing === "cancelled") clearLanding();
  }, [clearLanding, landing]);

  const confirming = confirmation?.state === "confirming";
  useEffect(() => {
    if (!confirming) return;
    let live = true;
    readUntilTeam(
      () => readBilling(workspaceId),
      accept,
      () => live,
    ).then(
      (team) => {
        if (live && team !== undefined) settle(team);
      },
      (caught: unknown) => {
        if (!live) return;
        hold({
          state: "error",
          error: asApiError(caught) ?? unexpectedError(),
        });
      },
    );
    return () => {
      live = false;
    };
  }, [accept, confirming, hold, settle, workspaceId]);

  const retry = useCallback(() => hold({ state: "confirming" }), [hold]);
  // A check that answers after the pane has gone changes no address.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const check = useCallback(async () => {
    const value = await readBilling(workspaceId);
    if (!mounted.current) return;
    accept(value);
    settle(value.plan === "team");
  }, [accept, settle, workspaceId]);
  return { confirmation, retry, check };
}
