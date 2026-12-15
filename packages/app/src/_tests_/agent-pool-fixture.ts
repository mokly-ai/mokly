import type { Billing } from "../api/types";

/** Usage starts at zero in the billing fixtures. */
export function emptyAgentPool(
  plan: Billing["plan"],
  editors: number,
): Billing["agentPool"] {
  const team = plan === "team";
  const paid = team && editors > 0;
  const minutes = team ? editors * 1200 : 300;
  const credits = team ? editors * 800 : null;
  return {
    plan,
    periodStart: paid ? "2030-09-15T12:00:00Z" : "2030-10-01T00:00:00Z",
    resetsAt: paid ? "2030-10-15T12:00:00Z" : "2030-11-01T00:00:00Z",
    secondsIncluded: minutes * 60,
    secondsUsed: 0,
    minutesIncluded: minutes,
    minutesUsed: 0,
    creditsIncludedCents: credits,
    creditsUsedCents: team ? 0 : null,
    creditsLeftCents: credits,
    overageSpentCents: team ? 0 : null,
    overageLimitCents: team ? 0 : null,
    // As the API answers: a Free pool accepts no overage, because it has no
    // billing period, and the fixture's Team pool accepts it.
    ...(team ? {} : { overageUnavailable: "no-billing-period" }),
    overageMinuteMillicents: team ? 300 : null,
    minutesSpent: false,
    creditsLow: credits === 0,
    creditsSpent: credits === 0,
  };
}
