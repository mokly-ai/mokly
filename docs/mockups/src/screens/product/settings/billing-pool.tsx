import { Input } from "../../../entries/design/input.mockup";
import { poolCopy, usage } from "../../../fixtures/agent-usage";
import { Action, Facts, Section } from "../page-parts";
import { ControlPlaceholder, factPlaceholder } from "../placeholders";

/**
 * The workspace's agent pool in the Billing pane, under the plan: the
 * session minutes and Mokly credits used this month, the overage past them
 * on Team, and the limit that an owner sets on it. Free has minutes and no
 * monthly credits, so it shows the minutes alone. The pool comes with the
 * billing read, so the pane's wait draws it too.
 */

/** Which month a drawing shows: in the pool, past it on Team, or on Free. */
export type PoolMonth = "team" | "overage" | "free";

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

/** The width of Save limit at a page action's size, in px. */
const saveLimitWidth = 100;

/**
 * The limit an owner sets on Team's overage, in its own form, because it
 * writes without the plan's Manage billing. Every other reader reads the
 * limit as a fact: the plan above already says that an owner manages
 * billing, so the pool does not say it again.
 */
function OverageLimit({ manageable }: { manageable: boolean }) {
  if (!manageable)
    return <Facts rows={[[poolCopy.limit, poolCopy.limitFact]]} />;
  return (
    <div className="fo-form">
      <Input
        moklyInstance="overage-limit"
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
export function AgentPool({
  month,
  manageable,
}: {
  month: PoolMonth;
  /** Whether the reader is an owner, who sets the overage limit. */
  manageable: boolean;
}) {
  return (
    <Section title={poolCopy.section}>
      <Facts rows={poolRows(month)} />
      {month !== "free" && <OverageLimit manageable={manageable} />}
    </Section>
  );
}

/**
 * The pool while billing is read, in its most common form, Team read by an
 * owner: each value a bar of one text line, the limit's field in its waiting
 * form, and a placeholder for Save limit, because the plan and the reader
 * decide whether it shows.
 */
export function AgentPoolWaiting() {
  return (
    <Section title={poolCopy.section}>
      <Facts
        rows={[
          factPlaceholder(poolCopy.minutes, "min(9em, 100%)"),
          factPlaceholder(poolCopy.credits, "min(9em, 100%)"),
          factPlaceholder(poolCopy.overage, "6em"),
          factPlaceholder(poolCopy.resets, "3em"),
        ]}
      />
      <div className="fo-form">
        <Input
          moklyInstance="overage-limit"
          label={poolCopy.limit}
          name="overage-limit"
          type="text"
          waiting
        />
        <div>
          <ControlPlaceholder size="md" width={saveLimitWidth} />
        </div>
      </div>
    </Section>
  );
}
