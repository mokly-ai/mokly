import type { ReactNode } from "react";

import { ownerManagesBilling } from "../../api/labels";
import type { Billing } from "../../api/types";
import { Action } from "../../components/action";
import {
  ExternalLink,
  Facts,
  Pending,
  Section,
  StateMessage,
} from "../../components/page-parts";
import {
  ControlPlaceholder,
  factPlaceholder,
} from "../../components/placeholders";
import { site } from "../../config";
import type { Write } from "../write";

import { money, seatRows, trialDays, unitAmount } from "./billing-facts";
import type { PlanSituation } from "./billing-facts";
import { AgentPoolWaiting } from "./billing-pool";

/** The width in px of Manage billing at a page action's size. */
const manageBillingWidth = 133;

/**
 * A subscribed workspace's layout, which its facts and their waits both draw:
 * a state above the facts where the subscription has one, the facts, what
 * the reader can do below them, and the agent pool under the plan.
 */
function TeamPlanLayout({
  alert,
  rows,
  below,
  pool,
}: {
  alert?: ReactNode;
  rows: readonly (readonly [string, ReactNode])[];
  below: ReactNode;
  pool: ReactNode;
}) {
  return (
    <div className="fo-stack">
      {alert}
      <section className="fo-section fo-section-flush">
        <Facts rows={rows} />
        {below}
      </section>
      {pool}
    </div>
  );
}

/**
 * The subscribed workspace's facts while billing is read, the most common
 * form: each value a bar of one text line, and a placeholder for the action,
 * which the plan and the reader decide, then the agent pool's wait, because
 * the pool comes with the same read. `plan` stands in the Plan value: the
 * read's name, or a bar where the read has not started.
 */
export function TeamPlanWaiting({ plan }: { plan: ReactNode }) {
  return (
    <TeamPlanLayout
      rows={[
        ["Plan", plan],
        factPlaceholder("Editors", "min(9em, 100%)"),
        factPlaceholder("Collaborators", "min(9em, 100%)"),
        factPlaceholder("Monthly total", "3em"),
        factPlaceholder("Renews", "3.5em"),
      ]}
      below={
        <div>
          <ControlPlaceholder size="md" width={manageBillingWidth} />
        </div>
      }
      pool={<AgentPoolWaiting />}
    />
  );
}

/**
 * The billing read, whether the pane loads or a returned Checkout confirms
 * the subscription. The plan is the value the read decides, so its place
 * names the read, visibly: a confirmation can last thirty seconds.
 */
export function TeamPlanWait({ label }: { label: string }) {
  return (
    <Pending label={label}>{(name) => <TeamPlanWaiting plan={name} />}</Pending>
  );
}

/**
 * A subscribed workspace: what it is paying for, and the one way to change
 * it. Payment failed is the state of the subscription rather than a failure of
 * this page — nothing was pressed and nothing was refused — so its one action
 * replaces Manage billing rather than joining it. `external` is whether the
 * Portal opens outside the app, as in the desktop app's window, where Manage
 * billing carries the external glyph too. `pool` is the agent pool, which
 * stands under the plan's facts.
 */
export function TeamPlan({
  billing,
  situation,
  portal,
  onPortal,
  external = false,
  pool,
}: {
  billing: Billing;
  situation: PlanSituation;
  portal: Write;
  onPortal: () => void;
  external?: boolean;
  pool: ReactNode;
}) {
  const manage = (
    label: string,
    testID: string,
    icon?: "external",
  ): ReactNode =>
    portal.around(
      <div>
        <Action
          label={portal.label(label, "Opening…")}
          tone="primary"
          size="md"
          icon={icon}
          write={portal}
          operation="Opening the billing portal"
          onPress={onPortal}
          testID={testID}
        />
      </div>,
    );
  return (
    <TeamPlanLayout
      alert={
        situation === "past-due" && (
          <StateMessage
            title="Payment failed"
            error
            // Only an owner may open the Portal, so an admin reads the failure
            // and is told below whose action it is rather than offered one the
            // API would refuse.
            action={
              billing.manageable
                ? manage(
                    "Update payment method",
                    "update-payment-method",
                    "external",
                  )
                : undefined
            }
          />
        )
      }
      rows={seatRows(billing, situation)}
      below={
        !billing.manageable ? (
          <p className="fo-copy">{ownerManagesBilling}</p>
        ) : (
          situation !== "past-due" &&
          manage(
            "Manage billing",
            "manage-billing",
            external ? "external" : undefined,
          )
        )
      }
      pool={pool}
    />
  );
}

/**
 * A workspace with no subscription, and what Team would cost it.
 *
 * A configured price Mokly could not verify against the catalogue leaves the
 * section its title and its way on, and takes away every amount: a number
 * Stripe would not charge is worse than no number, so the plans on the public
 * site are where the reader is sent for one. `external` is whether Checkout
 * opens outside the app, as in the desktop app's window, where Upgrade to Team
 * carries the external glyph. `pool` is the agent pool, which stands between
 * the headline and the Team section.
 */
export function FreePlan({
  billing,
  checkout,
  onCheckout,
  external = false,
  pool,
}: {
  billing: Billing;
  checkout: Write;
  onCheckout: () => void;
  external?: boolean;
  pool: ReactNode;
}) {
  const editor = unitAmount(billing, "editor");
  const collaborator = unitAmount(billing, "collaborator");
  const priced = editor !== undefined && collaborator !== undefined;
  return (
    <div className="fo-stack">
      <StateMessage title="Free for open-source catalogues" icon="project">
        Every project is public.
      </StateMessage>
      {pool}
      <Section title="Team">
        {priced && (
          <Facts
            rows={[
              ["Editor", money(editor) + " a month"],
              ["Collaborator", money(collaborator) + " a month"],
            ]}
          />
        )}
        {priced && (
          <p className="fo-copy">
            {"Team starts with a " + trialDays + "-day trial."}
          </p>
        )}
        {billing.manageable ? (
          checkout.around(
            <div>
              <Action
                label={checkout.label("Upgrade to Team", "Opening…")}
                tone="primary"
                size="md"
                icon={external ? "external" : undefined}
                write={checkout}
                operation="Opening checkout"
                onPress={onCheckout}
                testID="upgrade-to-team"
              />
            </div>,
          )
        ) : (
          <p className="fo-copy">{ownerManagesBilling}</p>
        )}
        {!priced && <ExternalLink to={site.pricing} label="Pricing" newTab />}
      </Section>
    </div>
  );
}
