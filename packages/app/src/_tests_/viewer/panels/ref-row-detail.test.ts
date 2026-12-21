import assert from "node:assert/strict";
import { test } from "node:test";

import { rowFor } from "../../../viewer/panels/ref-rows";
import { publishedDay } from "../../../viewer/resolution";
import type { RefRow } from "../../../viewer/switcher-row";
import { attempt, summary } from "../build-fixtures";

/*
 * A ready branch row names the day of the branch's head commit, as
 * `viewer-read-model.md` gives `committedAt`, and the day it published when
 * the provider gave no commit date.
 */

const committedAt = "2026-09-12T09:00:00Z";

/** A branch row whose newest attempt is ready. */
function readyRow(over: Partial<RefRow> = {}): RefRow {
  return {
    ref: { kind: "branch", name: "main" },
    title: "main",
    ready: "019a0000-0000-7000-8000-0000000000a1",
    newest: attempt(),
    newestBuild: null,
    ...over,
  };
}

/** The detail line of one row. */
function detail(row: RefRow): string | undefined {
  return rowFor(row, "acme", "catalogue", undefined).detail;
}

test("a ready branch row names the day of its head commit", () => {
  assert.equal(
    detail(readyRow({ committedAt })),
    "Committed " + publishedDay(committedAt),
  );
});

test("a ready branch row without a commit date names the day it published", () => {
  assert.equal(
    detail(readyRow({ committedAt: null })),
    "Published " + publishedDay(attempt().publishedAt),
  );
});

test("a branch row that is not ready says its state, not the commit day", () => {
  const publishing = readyRow({
    committedAt,
    newestBuild: summary({ state: "running" }),
  });
  assert.equal(detail(publishing), "Publishing now");
  const none = readyRow({ committedAt, ready: null, newest: null });
  assert.equal(detail(none), "No publication yet");
});
