import assert from "node:assert/strict";
import { test } from "node:test";

import { creditLine } from "../../../viewer/agent/credit-line";
import type {
  CreditFacts,
  CreditWords,
} from "../../../viewer/agent/credit-line";

// A Team pool names its renewal day in the reader's time zone, where 03:00
// UTC on the 15th is still the 14th.
process.env.TZ = "America/New_York";

const renews = "2026-10-15T03:00:00Z";

test("the credit line says what each case of the facts leaves, in the warning ink while credits are low, on overage and used up", () => {
  const cases: [string, CreditFacts, CreditWords][] = [
    [
      "a Team pool",
      { kind: "pool", leftCents: 940, resetsAt: renews, low: false },
      { words: "On Mokly credits · $9.40 left until 14 Oct", warning: false },
    ],
    [
      "a low Team pool",
      { kind: "pool", leftCents: 160, resetsAt: renews, low: true },
      {
        words: "Mokly credits are low · $1.60 left until 14 Oct",
        warning: true,
      },
    ],
    [
      "overage",
      { kind: "overage", spentCents: 1240, limitCents: 5000 },
      { words: "On overage · $12.40 of your $50 limit", warning: true },
    ],
    // Stripe cannot bill overage, so no overage room is left while the
    // limit still has room: the line names no limit.
    [
      "used-up credits",
      { kind: "spent", resetsAt: renews, spentCents: 0, limitCents: 5000 },
      { words: "Mokly credits are used up until 14 Oct", warning: true },
    ],
    [
      "a trial credit",
      { kind: "trial", leftCents: 320 },
      { words: "On your trial credit · $3.20 left", warning: false },
    ],
  ];
  for (const [name, facts, line] of cases)
    assert.deepEqual(creditLine(facts), line, name);
});
