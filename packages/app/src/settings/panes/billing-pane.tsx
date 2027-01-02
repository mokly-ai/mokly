import { useCallback, useRef, useState } from "react";

import type { AgentPool as Pool, Workspace, Project } from "../../api/types";
import { Action } from "../../components/action";
import { PaneError } from "../../components/resource-state";
import {
  openBillingPortal,
  readBilling,
  startCheckout,
} from "../../data/billing";
import { useOpensSoon } from "../../data/optional-configuration";
import { useResource } from "../../data/use-resource";
import {
  useAddressPathname,
  useAddressSearch,
  writeAddress,
} from "../../navigation/address";
import { recordCheckout } from "../checkout-record";
import type { CheckoutHost } from "../context";
import { addressedSection } from "../routes";
import { alwaysSendable, nothingToDo, useWrite } from "../write";

import { useCheckoutConfirmation } from "./billing-confirmation";
import { planSituation } from "./billing-facts";
import { FreePlan, TeamPlan, TeamPlanWait } from "./billing-plans";
import { AgentPool } from "./billing-pool";
import { useReconcilePlan } from "./billing-reconcile";
import {
  landingOf,
  openStripe,
  opensStripeOutside,
  withoutCheckout,
} from "./billing-stripe";
import { useFocusReads } from "./billing-watch";

/**
 * Plan, seats and the one way to change them.
 *
 * Every amount is the API's: the read reports both seat counts with the unit
 * amount of the price the deployment verified, and the pane computes the
 * monthly total from them, so no number here is one Stripe has not agreed to.
 * A deployment with no billing configured says so in the page's configuration
 * answer, and a pane that opens then sends no read. Where that answer is
 * missing, the read answers `operation-unavailable`. Neither is a failure of
 * this pane — nothing was pressed and nothing was refused — so it says the one
 * thing it knows where its facts would be.
 *
 * `checkout` is the surface's: the page a Checkout started now returns to,
 * which the pane records in the same step as it sends the reader to
 * Checkout, and what taking a landing off the address means for its return.
 */
export function BillingPane({
  workspace,
  project,
  checkout: host,
}: {
  workspace: Workspace;
  project?: Project;
  checkout: CheckoutHost;
}) {
  const pathname = useAddressPathname();
  const search = useAddressSearch();
  const landing = landingOf(search);
  const address = useRef({ pathname, search });
  address.current = { pathname, search };
  const surface = useRef(host);
  surface.current = host;
  // A success landing owns this pane's reads for its whole lifetime. Keeping
  // the ordinary resource lazy prevents it racing the bounded confirmation.
  const confirmationRead = useRef(
    landing === "success" ? workspace.id : undefined,
  );
  const opensSoon = useOpensSoon("billing");
  // Only a pane that opens under that answer skips its read. The answer can be
  // minutes old, so the desktop window's focus and Try again ask the API.
  const [skipsRead, setSkipsRead] = useState(opensSoon);
  const billing = useResource(
    () => readBilling(workspace.id),
    "billing:" + workspace.id,
    confirmationRead.current !== workspace.id && !(skipsRead && opensSoon),
  );
  // Taken apart rather than held as one value: the resource object is rebuilt
  // every render, and the confirmation must not restart with it.
  const { set: acceptRead } = billing;
  const shown =
    billing.state.status === "ready" ? billing.state.value : undefined;
  useReconcilePlan(shown, workspace.id, project?.id);
  // The read on screen when the limit's write answers, which takes the pool
  // that the write stored, so the pane shows what was saved.
  const onScreen = useRef(shown);
  onScreen.current = shown;
  const acceptPool = useCallback(
    (pool: Pool) => {
      const current = onScreen.current;
      if (current) acceptRead({ ...current, agentPool: pool });
    },
    [acceptRead],
  );

  const clearLanding = useCallback(() => {
    const now = address.current;
    if (landingOf(now.search) === undefined) return;
    writeAddress(withoutCheckout(now.pathname, now.search), true);
    surface.current.landingCleared(workspace.id);
  }, [workspace.id]);

  const {
    confirmation,
    retry,
    check: checkPlan,
  } = useCheckoutConfirmation({
    workspaceId: workspace.id,
    landing,
    accept: acceptRead,
    clearLanding,
  });
  const check = useWrite(nothingToDo, alwaysSendable);
  const checkAgain = useCallback(
    () => check.run(checkPlan),
    [check, checkPlan],
  );

  // A write that opens Stripe's own pages in this tab is done when the page
  // leaves for them, so its control stays busy until then. The desktop app's
  // window opens them in the system browser instead, so its control comes
  // back to rest, and the window reads the plan again when it gets focus back:
  // after Checkout, until the webhook writes Team or the bounded wait ends.
  const external = opensStripeOutside();
  const { reload } = billing;
  const readAgain = useCallback(() => {
    setSkipsRead(false);
    reload();
  }, [reload]);
  const readPlan = useCallback(() => readBilling(workspace.id), [workspace.id]);
  const watchCheckout = useFocusReads(
    workspace.id,
    readPlan,
    acceptRead,
    readAgain,
  );
  const checkout = useWrite(nothingToDo, alwaysSendable);
  const portal = useWrite(nothingToDo, alwaysSendable);
  // Each Checkout keeps the page of this visit, in the step that sends the
  // reader to it, so a press whose screen has gone records nothing.
  const { id: workspaceId } = workspace;
  const upgrade = useCallback(
    () =>
      void checkout.run(async () => {
        if (openStripe(checkout, await startCheckout(workspaceId))) {
          recordCheckout(
            { id: workspaceId },
            surface.current.visit(),
            Date.now(),
          );
        }
        if (external) watchCheckout();
      }),
    [checkout, external, watchCheckout, workspaceId],
  );
  const manage = useCallback(
    () =>
      void portal.run(async () =>
        openStripe(portal, await openBillingPortal(workspace.id)),
      ),
    [portal, workspace.id],
  );

  if (confirmation?.state === "confirming") {
    return <TeamPlanWait label="Confirming your subscription" />;
  }
  if (confirmation?.state === "error") {
    return (
      <PaneError
        title="Billing couldn’t load"
        error={confirmation.error}
        onRetry={retry}
      />
    );
  }
  if (confirmation?.state === "delayed") {
    return (
      <section className="review-inline">
        <p className="fo-notice" role="status">
          Still confirming your subscription
        </p>
        {check.around(
          <Action
            label={check.label("Check again", "Checking…")}
            tone="primary"
            size="md"
            write={check}
            operation="Checking your subscription"
            onPress={() => void checkAgain()}
            testID="check-subscription"
          />,
        )}
      </section>
    );
  }
  if (
    (opensSoon && billing.state.status === "loading") ||
    (billing.state.status === "error" &&
      billing.state.error.reason === "operation-unavailable")
  ) {
    return (
      <section className="fo-notice" role="status">
        Billing opens soon.
      </section>
    );
  }
  if (billing.state.status === "loading") {
    return <TeamPlanWait label="Loading billing" />;
  }
  if (billing.state.status === "error") {
    return (
      <PaneError
        title="Billing couldn’t load"
        error={billing.state.error}
        onRetry={readAgain}
      />
    );
  }
  const value = billing.state.value;
  // An older API can still send the plan without its agent pool.
  const pool = value.agentPool ? (
    <AgentPool
      workspaceId={workspace.id}
      pool={value.agentPool}
      manageable={value.manageable}
      onSaved={acceptPool}
      opened={addressedSection(search) === "pool"}
    />
  ) : undefined;
  return value.plan === "free" ? (
    <FreePlan
      billing={value}
      checkout={checkout}
      onCheckout={upgrade}
      external={external}
      pool={pool}
    />
  ) : (
    <TeamPlan
      billing={value}
      situation={planSituation(value)}
      portal={portal}
      onPortal={manage}
      external={external}
      pool={pool}
    />
  );
}
