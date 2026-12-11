import assert from "node:assert/strict";
import { test } from "node:test";

import { relativeDay } from "../../operator/format";

test("a last-active day reads Today, Yesterday or N days ago up to 30 days, then its date", () => {
  const today = "2026-09-15";
  for (const [day, words] of [
    ["2026-09-15", "Today"],
    ["2026-09-14", "Yesterday"],
    ["2026-09-13", "2 days ago"],
    ["2026-08-16", "30 days ago"],
    ["2026-08-15", "15 Aug"],
    ["2025-12-31", "31 Dec"],
    // A day after today, which only a clock behind the API's gives.
    ["2026-09-16", "Today"],
  ] as const)
    assert.equal(relativeDay(day, today), words, day);
});
