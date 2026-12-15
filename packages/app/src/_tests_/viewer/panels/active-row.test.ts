import assert from "node:assert/strict";
import { test } from "node:test";

import {
  activeRowId,
  queriedChoice,
  rowKeyAction,
  steppedChoice,
  steppedRowId,
} from "../../../viewer/panels/active-row";
import type { ActiveRowChoice } from "../../../viewer/panels/active-row";

/** The choice of a list that just opened under an empty search. */
const opened: ActiveRowChoice = { query: "", by: "start" };

/** The flags of a browser keyboard event that the key rule reads. */
interface Flags {
  shiftKey?: boolean;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  isComposing?: boolean;
  keyCode?: number;
}

/** A key press as the field hands it over: the browser's keyboard event. */
function press(key: string, flags: Flags = {}): { key: string } {
  return { key, ...flags };
}

test("until the reader acts, the start row is active while it is listed, else the first row", () => {
  const ids = ["main", "topic-1", "topic-2"];
  assert.deepEqual(
    [
      activeRowId(ids, opened, "topic-2"),
      activeRowId(ids, opened, "topic-9"),
      activeRowId(ids, opened, undefined),
    ],
    ["topic-2", "main", "main"],
  );
});

test("a start row that arrives after the list opened becomes active while the reader has not acted", () => {
  const ids = ["main", "topic-2"];
  const unedited = queriedChoice(opened, "");
  assert.deepEqual(
    [
      activeRowId(ids, unedited, undefined),
      activeRowId(ids, unedited, "topic-2"),
    ],
    ["main", "topic-2"],
  );
});

test("a step moves from the active start row, and a later start row no longer takes over", () => {
  const ids = ["main", "topic-1", "topic-2"];
  const stepped = steppedChoice(ids, opened, "topic-1", 1);
  assert.deepEqual(
    [activeRowId(ids, stepped, "topic-1"), activeRowId(ids, stepped, "main")],
    ["topic-2", "topic-2"],
  );
});

test("an edit makes the first match active, and a later start row no longer takes over", () => {
  const matches = ["topic-1", "topic-2"];
  const edited = queriedChoice(opened, "topic");
  assert.deepEqual(
    [
      activeRowId(matches, edited, "topic-2"),
      activeRowId(matches, edited, "topic-1"),
    ],
    ["topic-1", "topic-1"],
  );
});

test("a row chosen under a query does not come back when the query returns to it", () => {
  const topics = ["topic-1", "topic-2", "topic-3"];
  const edited = queriedChoice(opened, "topic");
  const chosen = steppedChoice(topics, edited, undefined, 1);
  const returned = queriedChoice(queriedChoice(chosen, "topic-"), "topic");
  assert.deepEqual(
    [
      activeRowId(topics, chosen, undefined),
      activeRowId(topics, returned, undefined),
    ],
    ["topic-2", "topic-1"],
  );
});

test("clearing the search after an edit makes the first row active, not the start row", () => {
  const typed = queriedChoice(opened, "t");
  const cleared = queriedChoice(typed, "");
  assert.deepEqual(
    [
      activeRowId(["main", "topic-1", "topic-2"], opened, "topic-2"),
      activeRowId(["topic-1", "topic-2"], typed, "topic-2"),
      activeRowId(["main", "topic-1", "topic-2"], cleared, "topic-2"),
    ],
    ["topic-2", "topic-1", "main"],
  );
});

test("a chosen row stays active while it is listed, and the first row takes over when it is not", () => {
  const ids = ["main", "topic-1", "topic-2"];
  const chosen = steppedChoice(ids, opened, "main", 1);
  assert.deepEqual(
    [
      activeRowId(ids, chosen, "main"),
      activeRowId(["main", "topic-2"], chosen, "main"),
    ],
    ["topic-1", "main"],
  );
});

test("an empty list has no active row, also after a step", () => {
  const stepped = steppedChoice([], opened, "main", 1);
  assert.deepEqual(
    [activeRowId([], opened, "main"), activeRowId([], stepped, "main")],
    [undefined, undefined],
  );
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

test("plain ArrowDown and ArrowUp step down and up", () => {
  assert.deepEqual(
    [rowKeyAction(press("ArrowDown")), rowKeyAction(press("ArrowUp"))],
    [
      { kind: "step", step: 1 },
      { kind: "step", step: -1 },
    ],
  );
});

test("an arrow with Shift, Alt, Control or Meta does nothing, so the field edits the text", () => {
  const modifiers: Flags[] = [
    { shiftKey: true },
    { altKey: true },
    { ctrlKey: true },
    { metaKey: true },
  ];
  for (const flags of modifiers)
    for (const key of ["ArrowDown", "ArrowUp"])
      assert.equal(
        rowKeyAction(press(key, flags)),
        undefined,
        key + " " + JSON.stringify(flags),
      );
});

test("plain Enter opens the active row in the same tab", () => {
  assert.deepStrictEqual(rowKeyAction(press("Enter")), {
    kind: "open",
    tab: "same",
  });
});

for (const [key, flags] of [
  ["Meta", { metaKey: true }],
  ["Control", { ctrlKey: true }],
] satisfies [string, Flags][]) {
  test(`${key}+Enter opens the active row in a new tab`, () => {
    assert.deepStrictEqual(rowKeyAction(press("Enter", flags)), {
      kind: "open",
      tab: "new",
    });
  });
}

for (const [keys, flags] of [
  ["Shift", { shiftKey: true }],
  ["Alt", { altKey: true }],
  ["Shift+Meta", { shiftKey: true, metaKey: true }],
  ["Shift+Control", { shiftKey: true, ctrlKey: true }],
  ["Alt+Meta", { altKey: true, metaKey: true }],
  ["Alt+Control", { altKey: true, ctrlKey: true }],
] satisfies [string, Flags][]) {
  test(`${keys}+Enter is reserved`, () => {
    assert.deepStrictEqual(rowKeyAction(press("Enter", flags)), {
      kind: "reserved",
    });
  });
}

test("no key acts while an input method composes", () => {
  const cases: [string, Flags][] = [
    ["Enter", { isComposing: true }],
    ["ArrowDown", { isComposing: true }],
    ["Enter", { keyCode: 229 }],
    ["ArrowUp", { keyCode: 229 }],
  ];
  for (const [key, flags] of cases)
    assert.equal(
      rowKeyAction(press(key, flags)),
      undefined,
      key + " " + JSON.stringify(flags),
    );
});

test("Escape, ArrowLeft and a letter do nothing", () => {
  assert.deepEqual(
    ["Escape", "ArrowLeft", "a"].map((key) => rowKeyAction(press(key))),
    [undefined, undefined, undefined],
  );
});
