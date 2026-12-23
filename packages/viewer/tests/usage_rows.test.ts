import assert from "node:assert/strict";
import { test } from "node:test";

import { Window } from "happy-dom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { UsageRow } from "@mokly/model";

import { sectionRows, WorkspaceUsage } from "../src/shell/workspace_usage.js";

/** One row of the consumer screen, with chosen fields replaced. */
function row(overrides: Partial<UsageRow> = {}): UsageRow {
  return {
    entryPath: "screens/consumer",
    entryKind: "screen",
    title: "Consumer screen",
    viewport: "mobile",
    colorScheme: "light",
    instanceKey: "a".repeat(64),
    direct: true,
    removed: false,
    comparisonEligible: false,
    instances: 1,
    views: 2,
    ...overrides,
  };
}

test("a row keeps its key when an update changes only comparison eligibility", () => {
  const [unchanged] = sectionRows([row()], "affected");
  const [classified] = sectionRows(
    [row({ comparisonEligible: true })],
    "affected",
  );
  assert.equal(classified!.key, unchanged!.key);
  assert.equal(classified!.href, `${unchanged!.href}&comparison=side`);
});

test("the current and removed rows of one entry have different keys", () => {
  const rows = sectionRows([row(), row({ removed: true })], "used-by");
  assert.equal(rows.length, 2);
  assert.notEqual(rows[0]!.key, rows[1]!.key);
});

test("a removed row keeps its key alone and beside the current row of its entry", () => {
  const removed = row({ removed: true });
  const [alone] = sectionRows([removed], "used-by");
  const beside = sectionRows([row(), removed], "used-by");
  assert.deepEqual(
    beside.map(({ removed }) => removed),
    [false, true],
  );
  assert.equal(beside[1]!.key, alone!.key);
});

test("a row keeps its key with and without another entry's row before it", () => {
  const [alone] = sectionRows([row()], "used-by");
  const after = sectionRows(
    [row({ entryPath: "screens/changed", title: "Changed screen" }), row()],
    "used-by",
  );
  assert.deepEqual(
    after.map(({ id }) => id),
    ['["screens/changed",false]', '["screens/consumer",false]'],
  );
  assert.equal(after[1]!.key, alone!.key);
});

test("a row keeps its key when another instance of its entry comes first", () => {
  const [alone] = sectionRows([row()], "used-by");
  const [updated] = sectionRows(
    [row({ instanceKey: "b".repeat(64), instances: 2 })],
    "used-by",
  );
  assert.equal(updated!.use?.instances, 2);
  assert.equal(updated!.key, alone!.key);
  assert.equal(
    new URL(updated!.href, "https://example.test").searchParams.get("instance"),
    "b".repeat(64),
  );
});

test("a row keeps its key beside another entry with the same title", () => {
  const [alone] = sectionRows([row()], "used-by");
  const after = sectionRows(
    [row({ entryPath: "screens/twin", title: "Consumer screen" }), row()],
    "used-by",
  );
  assert.deepEqual(
    after.map(({ id }) => id),
    ['["screens/twin",false]', '["screens/consumer",false]'],
  );
  assert.equal(after[1]!.key, alone!.key);
});

test("rows that differ only in eligibility stay apart with distinct keys", () => {
  const rows = sectionRows(
    [row(), row({ comparisonEligible: true })],
    "affected",
  );
  assert.deepEqual(
    rows.map(({ key }) => key),
    [
      '["screen","screens/consumer",false]',
      '["screen","screens/consumer",false]#1',
    ],
  );
});

test("the Affected section shows each row's recorded counts and opens its first link", () => {
  const html = renderToStaticMarkup(
    createElement(WorkspaceUsage, {
      data: {
        entry: { kind: "component" },
        usedBy: [],
        affected: [
          row({ instances: 3, views: 2 }),
          Object.assign(
            row({
              viewport: "desktop",
              instanceKey: "c".repeat(64),
              instances: 4,
              views: 3,
            }),
            { later: 1 },
          ),
          row({
            entryPath: "components/removed",
            entryKind: "component",
            title: "Removed consumer",
            removed: true,
            direct: false,
            viewport: "desktop",
            colorScheme: "dark",
            instanceKey: "b".repeat(64),
            instances: 2,
            views: 4,
            comparisonEligible: true,
          }),
        ],
      },
      delivery: { status: "ready" },
      useCases: [],
    }),
  );
  const { document } = new Window();
  document.body.innerHTML = html;
  const items = document.querySelectorAll(
    '[data-inspect-section="affected"] li',
  );
  assert.deepEqual(
    Array.from(items, (item) => ({
      title: item.querySelector(".mbk-usage-title")?.textContent,
      href: item.querySelector("a")?.getAttribute("href"),
      counts: item.querySelector(".mbk-usage-use-text")?.textContent,
    })),
    [
      {
        title: "Consumer screen",
        href: `/view/screens/consumer/?viewport=mobile&scheme=light&instance=${"a".repeat(64)}`,
        counts: "3 instances",
      },
      {
        title: "Consumer screen",
        href: `/view/screens/consumer/?viewport=desktop&scheme=light&instance=${"c".repeat(64)}`,
        counts: "4 instances",
      },
      {
        title: "Removed consumer · Removed",
        href: `/view/components/removed/?viewport=desktop&scheme=dark&instance=${"b".repeat(64)}&comparison=side`,
        counts: "Nested use, 2 instances",
      },
    ],
  );
});
