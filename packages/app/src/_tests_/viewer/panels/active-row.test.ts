import assert from "node:assert/strict";
import { test } from "node:test";

import { activeRowId, steppedRowId } from "../../../viewer/panels/active-row";

test("the chosen row stays active while it is listed for the same query", () => {
  assert.equal(
    activeRowId(
      ["topic-1", "topic-2"],
      { query: "topic", id: "topic-2" },
      "topic",
    ),
    "topic-2",
  );
});

test("the first row is active when no row was chosen", () => {
  assert.equal(
    activeRowId(["main", "topic-1"], { query: "", id: undefined }, ""),
    "main",
  );
});

test("the first row is active when the chosen row is no longer listed", () => {
  assert.equal(
    activeRowId(["main", "topic-1"], { query: "", id: "topic-9" }, ""),
    "main",
  );
});

test("a new query selects the first row even when the chosen row still matches", () => {
  assert.equal(
    activeRowId(
      ["topic-1", "topic-2"],
      { query: "topic", id: "topic-2" },
      "topic-",
    ),
    "topic-1",
  );
});

test("an empty list has no active row", () => {
  assert.equal(activeRowId([], { query: "", id: "main" }, ""), undefined);
});

test("from a listed row, a step down selects the next row and a step up selects the previous row", () => {
  const ids = ["main", "topic-1", "topic-2"];
  assert.deepEqual(
    [steppedRowId(ids, "topic-1", 1), steppedRowId(ids, "topic-1", -1)],
    ["topic-2", "main"],
  );
});

test("a step down from the last row and a step up from the first row wrap", () => {
  const ids = ["main", "topic-1", "topic-2"];
  assert.deepEqual(
    [steppedRowId(ids, "topic-2", 1), steppedRowId(ids, "main", -1)],
    ["main", "topic-2"],
  );
});

test("from an unlisted row, a step down selects the first row and a step up selects the last row", () => {
  const ids = ["main", "topic-1", "topic-2"];
  assert.deepEqual(
    [steppedRowId(ids, "topic-9", 1), steppedRowId(ids, "topic-9", -1)],
    ["main", "topic-2"],
  );
});

test("with no starting row, a step down selects the first row and a step up selects the last row", () => {
  const ids = ["main", "topic-1", "topic-2"];
  assert.deepEqual(
    [steppedRowId(ids, undefined, 1), steppedRowId(ids, undefined, -1)],
    ["main", "topic-2"],
  );
});

test("a step in either direction selects no row when the list is empty", () => {
  assert.deepEqual(
    [steppedRowId([], "main", 1), steppedRowId([], "main", -1)],
    [undefined, undefined],
  );
});
