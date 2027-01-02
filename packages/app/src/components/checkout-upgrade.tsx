import { useCallback } from "react";

import type { Billing } from "../api/types";
import { readBilling, startCheckout } from "../data/billing";
import { useOpensSoon } from "../data/optional-configuration";
import {
  useInvalidateResources,
  workspaceResourceScope,
} from "../data/resource-invalidation";
import { useAddressPathname, useAddressSearch } from "../navigation/address";
import { useSession } from "../session/context";
import { recordedPage } from "../settings/billing-return";
import { recordCheckout } from "../settings/checkout-record";
import type { CheckoutWorkspace } from "../settings/checkout-record";
import {
  openStripe,
  opensStripeOutside,
} from "../settings/panes/billing-stripe";
import { useFocusReads } from "../settings/panes/billing-watch";
import { alwaysSendable, nothingToDo, useWrite } from "../settings/write";

import { Action } from "./action";
import type { ActionTone } from "./action";
import { formFailure } from "./form-failure";

/** The workspace an owner's Upgrade starts Checkout for, and where. */
export interface CheckoutStart {
  /** The workspace whose plan Checkout changes. */
  workspace: CheckoutWorkspace;
  /**
   * The title of the page that Upgrade is pressed on. The Checkout record
   * keeps it with the page, so a compact landing's way back names the page.
   */
  title: string;
}

/**
 * The plan again on window focus, in the desktop app's window, where Checkout
 * opens in the system browser and focus is the window's only sign that the
 * reader is back. The first focus after the window opened Checkout reads
 * billing until a read reports Team or the bounded wait ends, as the Billing
 * pane does. A plain focus, or a failed read in that wait, reads the
 * workspace again. A Team read refreshes the workspace, whose plan the page
 * gates on, so the gate lifts. A browser tab subscribes to nothing.
 *
 * Answers the call that records that the window opened Checkout.
 */
function usePlanOnFocus(workspaceId: string): () => void {
  const invalidate = useInvalidateResources();
  const reread = useCallback(
    () => invalidate([workspaceResourceScope(workspaceId)]),
    [invalidate, workspaceId],
  );
  const readPlan = useCallback(() => readBilling(workspaceId), [workspaceId]);
  const accept = useCallback(
    (value: Billing) => {
      if (value.plan === "team") reread();
    },
    [reread],
  );
  return useFocusReads(workspaceId, readPlan, accept, reread);
}

/**
 * An owner's Upgrade: one press starts Stripe's Checkout for the workspace,
 * as the Billing pane's Upgrade to Team does, from the page it is pressed on.
 * The tab keeps that page, with its title, as the signed-in account's
 * Checkout record in the same step as it leaves, so the Checkout landing
 * returns to it. In the desktop app's window, Upgrade carries the external
 * glyph, Checkout opens in the system browser, and the control comes back to
 * rest.
 *
 * While its write runs, the control keeps its place and reads Opening… until
 * the page leaves. A refused start says its cause above the control, which
 * reads the way back where the same start can succeed. A deployment with no
 * billing refuses every start, which the page's configuration answer says
 * before a press and the refusal says after one. Either is a notice rather
 * than a refused write: billing opens soon stands where a cause would, with no
 * reference, and Upgrade is disabled, because no press can succeed.
 */
export function CheckoutUpgrade({
  checkout,
  tone,
  size,
  testID,
}: {
  checkout: CheckoutStart;
  tone?: ActionTone;
  size: "sm" | "md" | "lg";
  testID?: string;
}) {
  const { title } = checkout;
  const { id } = checkout.workspace;
  const pathname = useAddressPathname();
  const search = useAddressSearch();
  const { state } = useSession();
  const userId =
    state.status === "signed-in" ? state.session.user.id : undefined;
  const external = opensStripeOutside();
  const watchCheckout = usePlanOnFocus(id);
  const write = useWrite(nothingToDo, alwaysSendable);
  const unconfigured = useOpensSoon("billing");
  // The record is made in the step that sends the reader to Checkout, so a
  // press whose screen has gone records nothing. It is the signed-in
  // account's, and a reader whom no session names keeps none.
  const upgrade = useCallback(
    () =>
      void write.run(async () => {
        const left = openStripe(write, await startCheckout(id));
        if (left && userId !== undefined) {
          recordCheckout(
            { id },
            { userId, page: recordedPage(pathname, search, title) },
            Date.now(),
          );
        }
        if (external) watchCheckout();
      }),
    [external, id, pathname, search, title, userId, watchCheckout, write],
  );
  // Billing that this deployment has not opened is not a refused write: no
  // retry can succeed, so the fragment is never handed it, and the control
  // keeps its own label. A start that runs or was refused speaks for itself,
  // also when the configuration answer changes meanwhile.
  const opensSoon = write.error
    ? write.error.reason === "operation-unavailable"
    : unconfigured && !write.pending;
  const failure = formFailure(
    { pending: write.pending, error: opensSoon ? undefined : write.error },
    {},
  );
  return (
    <>
      {opensSoon && (
        <p className="fo-notice" role="status">
          Billing opens soon.
        </p>
      )}
      {failure.around(
        <Action
          label={failure.label("Upgrade", "Opening…", "Try again")}
          tone={tone}
          size={size}
          icon={external ? "external" : undefined}
          write={write}
          operation="Opening checkout"
          disabled={opensSoon}
          onPress={upgrade}
          testID={testID}
        />,
      )}
    </>
  );
}
