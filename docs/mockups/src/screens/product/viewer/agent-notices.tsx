import type { ReactNode } from "react";

import { ErrorDetails } from "../../../components/error-details";
import { creditCopy } from "../../../fixtures/agent-usage";
import { AgentGlyph } from "../agent-icons";

/**
 * The credit lines over the composer: Team's credits in use, low and past
 * their pool, and on Free the member's own trial credit.
 */
export type CreditLine = "inUse" | "low" | "overage" | "trial";

/**
 * One quiet line over the composer while turns run on Mokly credits: what
 * is left this month, and the same line in the warning ink once the credits
 * run low or the workspace runs on overage. A turn on the member's own
 * login, or on the workspace's, draws no line.
 */
export function CreditNotice({ line }: { line: CreditLine }) {
  return (
    <p
      className="fo-agent-credits"
      data-tone={line === "low" || line === "overage" ? "warning" : undefined}
      role="status"
    >
      <AgentGlyph name="credits" size={14} />
      <span>{creditCopy[line]}</span>
    </p>
  );
}

/**
 * A notice in the composer's place, for what stops the next message: its
 * title, one line of why where the title does not say it, and the way on.
 */
export function AgentBlock({
  title,
  detail,
  action,
  reference,
}: {
  title: string;
  detail?: string;
  action?: ReactNode;
  /** The reference Mokly answered with, where a failure stopped the session. */
  reference?: string;
}) {
  return (
    <section className="fo-agent-block" role="status">
      <p className="fo-agent-block-title">{title}</p>
      {detail && <p className="fo-agent-block-detail">{detail}</p>}
      {action && <div className="fo-agent-block-action">{action}</div>}
      <ErrorDetails reference={reference} />
    </section>
  );
}
