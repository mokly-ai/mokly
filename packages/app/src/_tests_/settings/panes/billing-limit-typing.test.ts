import assert from "node:assert/strict";
import { test } from "node:test";

import { typedLimit } from "../../../settings/panes/billing-pool-facts";

test("the limit field takes the usual typings of a whole amount", () => {
  // Each typed text, and the whole US dollars it saves; undefined leaves
  // Save limit disabled.
  const cases: readonly (readonly [string, number | undefined])[] = [
    ["50", 50],
    ["0", 0],
    [" 25 ", 25],
    ["050", 50],
    ["$50", 50],
    ["1,000", 1000],
    ["$1,000", 1000],
    ["12,345,678", 12345678],
    ["50.00", 50],
    ["$1,000.00", 1000],
    ["2147483647", 2147483647],
    ["2,147,483,647", 2147483647],
    ["2147483648", undefined],
    ["", undefined],
    ["   ", undefined],
    ["$", undefined],
    ["50,00", undefined],
    ["1,00", undefined],
    ["1,0000", undefined],
    [",100", undefined],
    ["100,", undefined],
    ["1.000", undefined],
    ["50.5", undefined],
    ["50.", undefined],
    ["50.000", undefined],
    [".00", undefined],
    ["-5", undefined],
    ["50 USD", undefined],
    ["$$50", undefined],
  ];
  for (const [text, saves] of cases) {
    assert.equal(typedLimit(text), saves, JSON.stringify(text));
  }
});
