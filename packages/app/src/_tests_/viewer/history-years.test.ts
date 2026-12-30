import assert from "node:assert/strict";
import { test } from "node:test";

import { drawHistory, groups, sha } from "./history-draw";
import { historyEntry } from "./history-fixtures";

test("a day of another year is a group of its own and names its year, and so does a pinned commit", async () => {
  const day = (digit: string, time: string) =>
    historyEntry({ sha: sha(digit), title: digit, author: "Cal Moore", time });
  const { html } = await drawHistory(
    {
      items: [
        day("a", "2026-03-02T15:05:00Z"),
        // 22:00 on 31 December 2025 in New York, already 2026 in UTC.
        day("b", "2026-01-01T03:00:00Z"),
        day("c", "2025-03-02T15:05:00Z"),
      ],
      pinned: day("d", "2025-03-02T14:00:00Z"),
    },
    { shownCommit: sha("d") },
  );
  assert.deepEqual(
    groups(html).map((group) => [group.label, group.rows.map((r) => r.words)]),
    [
      [
        "Open commit",
        [["d", "Cal Moore · Mar 2, 2025, 09:00 AM", "ddddddd", "Current"]],
      ],
      ["Mar 2", [["a", "Cal Moore · 10:05 AM", "aaaaaaa"]]],
      ["Dec 31, 2025", [["b", "Cal Moore · 10:00 PM", "bbbbbbb"]]],
      ["Mar 2, 2025", [["c", "Cal Moore · 10:05 AM", "ccccccc"]]],
    ],
  );
});
