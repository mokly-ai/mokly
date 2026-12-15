import { useEffect, useRef } from "react";

import type { AgentPool as Pool } from "../../api/types";
import { Field } from "../../components/field";
import { Facts, Section } from "../../components/page-parts";
import {
  ControlPlaceholder,
  factPlaceholder,
} from "../../components/placeholders";

import { OverageLimitForm, OverageOnHold } from "./billing-limit";
import { limitFact, poolCopy, poolRows } from "./billing-pool-facts";

/** The width in px of Save limit at a page action's size. */
const saveLimitWidth = 100;

/**
 * The workspace's agent pool, under the plan: the session minutes and Mokly
 * credits used in the period, the overage past them on Team, and the limit
 * on that overage. Free has minutes and no monthly credits, so it shows the
 * minutes alone, and no limit.
 *
 * Only an owner sets the limit, through its own form. Every other reader of
 * the pane reads it as a fact: the plan above already says that an owner
 * manages billing, so the pool does not say it again. When the period
 * accepts no overage, one line under the limit, the field or the fact, says
 * why. Free has no limit, so it has no line.
 */
export function AgentPool({
  workspaceId,
  pool,
  manageable,
  onSaved,
  opened = false,
}: {
  workspaceId: string;
  pool: Pool;
  /** Whether the reader is an owner, who sets the overage limit. */
  manageable: boolean;
  /** Put the pool that the limit's write stored into the billing read. */
  onSaved: (pool: Pool) => void;
  /**
   * Whether the address opens Billing at the pool: the pool then scrolls into
   * view and its heading takes the focus, once, when it shows.
   */
  opened?: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!opened) return;
    heading.current?.scrollIntoView({ block: "start" });
    heading.current?.focus({ preventScroll: true });
  }, [opened]);
  return (
    <Section title={poolCopy.section} headingRef={opened ? heading : undefined}>
      <Facts rows={poolRows(pool)} />
      {pool.plan === "team" &&
        (manageable ? (
          <OverageLimitForm
            workspaceId={workspaceId}
            pool={pool}
            onSaved={onSaved}
          />
        ) : (
          <>
            <Facts rows={[[poolCopy.limit, limitFact(pool)]]} />
            <OverageOnHold pool={pool} />
          </>
        ))}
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
        <Field label={poolCopy.limit} name="overage-limit" waiting />
        <div>
          <ControlPlaceholder size="md" width={saveLimitWidth} />
        </div>
      </div>
    </Section>
  );
}
