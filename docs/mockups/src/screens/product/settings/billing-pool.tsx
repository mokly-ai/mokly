import { Input } from "../../../entries/design/input.mockup";
import { WriteFailure } from "../../../entries/design/write-failure.mockup";
import { poolCopy, usage } from "../../../fixtures/agent-usage";
import { causes, failureReference } from "../../../fixtures/product-states";
import { Action, Facts, Section } from "../page-parts";
import { ControlPlaceholder, factPlaceholder } from "../placeholders";

/**
 * The workspace's agent pool in the Billing pane, under the plan: the
 * session minutes and Mokly credits used in the period, the overage past
 * them on Team, and the limit that an owner sets on it. Free has minutes and
 * no monthly credits, so it shows the minutes alone. A Team pool resets when
 * its billing period renews, and a Free pool on the first of each calendar
 * month. The pool comes with the billing read, so the pane's wait draws it
 * too.
 */

/**
 * Which period a drawing shows: in the pool, past it on Team, at the
 * overage limit on Team, on Team with its overage on hold, or on Free.
 */
export type PoolMonth = "team" | "overage" | "limit" | "on-hold" | "free";

/**
 * Why a Team period accepts no overage, as the billing read names it. The
 * pool says so in one line under the overage limit.
 */
export type OverageUnavailable = keyof typeof poolCopy.overageUnavailable;

/**
 * The facts of each Team period. The overage fact names the period by the
 * day it resets. At the limit it says so in the words of the panel's overage
 * line, because the turns on Mokly credits then wait.
 */
const teamMonths = {
  team: {
    ...usage.team,
    overage: poolCopy.thisPeriod(usage.team.noOverage),
  },
  overage: {
    ...usage.overage,
    resets: usage.team.resets,
    overage: poolCopy.thisPeriod(usage.overage.spent),
  },
  limit: {
    ...usage.overage,
    resets: usage.team.resets,
    overage: usage.overage.atLimit,
  },
  "on-hold": { ...usage.onHold, resets: usage.team.resets },
} as const;

/** The pool's facts for one month. */
function poolRows(month: PoolMonth): readonly (readonly [string, string])[] {
  if (month === "free")
    return [
      [poolCopy.minutes, usage.free.minutes],
      [poolCopy.resets, usage.free.resets],
    ];
  const pool = teamMonths[month];
  return [
    [poolCopy.minutes, pool.minutes],
    [poolCopy.credits, pool.credits],
    [poolCopy.overage, pool.overage],
    [poolCopy.resets, pool.resets],
  ];
}

/** The line under the overage limit that says why overage is on hold. */
function OnHold({ cause }: { cause: OverageUnavailable }) {
  return <p className="fo-copy">{poolCopy.overageUnavailable[cause]}</p>;
}

/** The width of Save limit at a page action's size, in px. */
const saveLimitWidth = 100;

/**
 * Save limit's write: running, or refused while Mokly was busy. The form
 * keeps the limit that the owner typed in both.
 */
export type LimitWrite = "saving" | "refused";

/**
 * The limit an owner sets on Team's overage, in its own form, because it
 * writes without the plan's Manage billing. Every other reader reads the
 * limit as a fact: the plan above already says that an owner manages
 * billing, so the pool does not say it again. At rest the field holds the
 * stored limit. While the write runs, Save limit keeps its place with its
 * working word and the field waits disabled with the new limit that the
 * owner typed, which it keeps after a refusal.
 * A refusal stands above the control, which reads Try again, because the
 * same request can succeed. When the period accepts no overage, one line
 * under the limit says why, in the same words for every reader: under the
 * fact, or under the field and its helper, before Save limit, which still
 * saves a limit for later.
 */
function OverageLimit({
  manageable,
  write,
  hold,
}: {
  manageable: boolean;
  write?: LimitWrite;
  hold?: OverageUnavailable;
}) {
  const line = hold && <OnHold cause={hold} />;
  if (!manageable)
    return (
      <>
        <Facts rows={[[poolCopy.limit, poolCopy.limitFact]]} />
        {line}
      </>
    );
  const saving = write === "saving";
  const save = (
    <Action
      instance="billing-save-limit"
      label={
        saving
          ? poolCopy.saving
          : write === "refused"
            ? "Try again"
            : poolCopy.save
      }
      tone="secondary"
      size="md"
      busy={saving ? poolCopy.savingHeard : undefined}
    />
  );
  return (
    <div className="fo-form">
      <Input
        moklyInstance="overage-limit"
        label={poolCopy.limit}
        name="overage-limit"
        type="text"
        value={
          write === undefined ? usage.team.limitField : usage.team.limitTyped
        }
        helper={poolCopy.limitHelper}
        // The registered input refuses an `undefined` value, so the field
        // takes `disabled` only while the write runs.
        {...(saving ? { disabled: true } : {})}
      />
      {line}
      {write === "refused" ? (
        <WriteFailure
          moklyInstance="billing-limit-failure"
          cause={causes.busy}
          reference={failureReference}
          control={save}
        />
      ) : (
        <div>{save}</div>
      )}
    </div>
  );
}

/** The agent pool's section, under the plan. */
export function AgentPool({
  month,
  manageable,
  limit,
  hold,
}: {
  month: PoolMonth;
  /** Whether the reader is an owner, who sets the overage limit. */
  manageable: boolean;
  /** Save limit's write, while it runs or after Mokly refused it. */
  limit?: LimitWrite;
  /** Why the Team period accepts no overage, when the read names a cause. */
  hold?: OverageUnavailable;
}) {
  return (
    <Section title={poolCopy.section}>
      <Facts rows={poolRows(month)} />
      {month !== "free" && (
        <OverageLimit manageable={manageable} write={limit} hold={hold} />
      )}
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
