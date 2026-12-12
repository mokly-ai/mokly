import { day } from "../../api/labels";
import type { AgentSession } from "../../data/agent-sessions";
import { money } from "../../settings/panes/billing-facts";

import { noticeCopy } from "./copy";

/** The credit facts of a session, which only its starter reads. */
export type CreditFacts = NonNullable<AgentSession["credits"]>;

/** The credit line's words, and whether its glyph takes the warning ink. */
export interface CreditWords {
  words: string;
  warning: boolean;
}

/**
 * The credit line over the starter's composer, from the facts of the session
 * read, as `agent-usage-notices.md` gives it: what is left of a Team pool
 * until its period renews, the overage spent of its limit, that the Mokly
 * credits are used up until the renewal once the pool and its overage room
 * are, whatever left no overage room, or what is left of the starter's trial
 * credit on Free. Low credits, overage and used-up credits take the warning
 * ink. The renewal day is the reader's own day, as Billing's is. Facts whose
 * renewal cannot be read draw no line, so the line never names a wrong day.
 */
export function creditLine(credits: CreditFacts): CreditWords | undefined {
  const copy = noticeCopy.credit;
  switch (credits.kind) {
    case "pool": {
      const date = day(credits.resetsAt);
      if (date === undefined) return undefined;
      const left = money(credits.leftCents);
      return credits.low
        ? { words: copy.low(left, date), warning: true }
        : { words: copy.pool(left, date), warning: false };
    }
    case "overage":
      return {
        words: copy.overage(
          money(credits.spentCents),
          money(credits.limitCents),
        ),
        warning: true,
      };
    case "spent": {
      const date = day(credits.resetsAt);
      if (date === undefined) return undefined;
      return { words: copy.usedUp(date), warning: true };
    }
    case "trial":
      return { words: copy.trial(money(credits.leftCents)), warning: false };
  }
}
