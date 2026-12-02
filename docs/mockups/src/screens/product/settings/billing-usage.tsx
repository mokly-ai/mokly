import type { Viewport } from "@mokly/mokly";

import { Input } from "../../../entries/design/input.mockup";
import { poolCopy, usage } from "../../../fixtures/agent-usage";
import { billing } from "../../../fixtures/product-states";
import { Action, Facts, Section } from "../page-parts";

import { FreePlan, TeamPlan, canManageBilling } from "./billing-plans";
import type { Role } from "./billing-plans";
import { SettingsSurface } from "./surface";

/**
 * The workspace's agent pool in the Billing pane: the session minutes and
 * Mokly credits used this month, the overage past them on Team, and the
 * limit an owner sets on it. Free has minutes and no monthly credits, so it
 * shows the minutes alone.
 */

/** Which month a drawing shows: in the pool, past it on Team, or on Free. */
type PoolMonth = "team" | "overage" | "free";

/** The pool's facts for one month. */
function poolRows(month: PoolMonth): readonly (readonly [string, string])[] {
  if (month === "free")
    return [
      [poolCopy.minutes, usage.free.minutes],
      [poolCopy.resets, usage.resets],
    ];
  const pool = month === "overage" ? usage.overage : usage.team;
  return [
    [poolCopy.minutes, pool.minutes],
    [poolCopy.credits, pool.credits],
    [
      poolCopy.overage,
      poolCopy.thisMonth(
        month === "overage" ? usage.overage.spent : usage.team.noOverage,
      ),
    ],
    [poolCopy.resets, usage.resets],
  ];
}

/**
 * The limit an owner sets on Team's overage, in its own form, because it
 * writes without the plan's Manage billing. An admin reads the limit as a
 * fact, beside the sentence that an owner manages billing.
 */
function OverageLimit({ role }: { role: Role }) {
  if (!canManageBilling(role))
    return (
      <>
        <Facts rows={[[poolCopy.limit, poolCopy.limitFact]]} />
        <p className="fo-copy">{billing.copy.adminReads}</p>
      </>
    );
  return (
    <div className="fo-form">
      <Input
        label={poolCopy.limit}
        name="overage-limit"
        type="text"
        value={usage.team.limitField}
        helper={poolCopy.limitHelper}
      />
      <div>
        <Action
          instance="billing-save-limit"
          label={poolCopy.save}
          tone="secondary"
          size="md"
        />
      </div>
    </div>
  );
}

/** The agent pool's section, under the plan. */
function AgentPool({ month, role }: { month: PoolMonth; role: Role }) {
  return (
    <Section title={poolCopy.section}>
      <Facts rows={poolRows(month)} />
      {month !== "free" && <OverageLimit role={role} />}
    </Section>
  );
}

/** The Billing pane with the agent pool under the plan. */
function UsagePane({
  viewport,
  month,
  role = "owner",
  screen,
}: {
  viewport: Viewport;
  month: PoolMonth;
  role?: Role;
  screen: string;
}) {
  const pool = <AgentPool month={month} role={role} />;
  return (
    <SettingsSurface
      pane="billing"
      state={month === "free" ? "empty" : "default"}
      screen={screen}
      viewport={viewport}
      title="Billing"
    >
      {month === "free" ? (
        <FreePlan role={role}>{pool}</FreePlan>
      ) : (
        <TeamPlan plan="team" role={role}>
          {pool}
        </TeamPlan>
      )}
    </SettingsSurface>
  );
}

/** The folder of the agent pool's drawings. */
const usagePath = "product/settings/billing/agents";

/** Team, read by its owner: the pool in use, and the overage limit to set. */
// status: "ahead" (agent sessions)
export function SettingsBillingAgentsScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <UsagePane viewport={viewport} month="team" screen={usagePath} />;
}

/** Team past its credits for the month, on overage up to its limit. */
export function SettingsBillingAgentsOverageScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <UsagePane
      viewport={viewport}
      month="overage"
      screen={usagePath + "/overage"}
    />
  );
}

/** Free: the workspace's session minutes, under the upgrade to Team. */
export function SettingsBillingAgentsFreeScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <UsagePane viewport={viewport} month="free" screen={usagePath + "/free"} />
  );
}

/** Team read by an admin, who reads the limit and sets nothing. */
export function SettingsBillingAgentsAdminScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <UsagePane
      viewport={viewport}
      month="team"
      role="admin"
      screen={usagePath + "/admin"}
    />
  );
}
