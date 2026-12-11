import assert from "node:assert/strict";
import { test } from "node:test";

import type { Box, ElementLayer } from "@mokly/frame";
import type { ComponentRangeRecord } from "@mokly/model";

import type { ElementRef } from "../src/host/types.js";
import { matchElement, planElementMatch } from "../src/shell/element_match.js";

import { layer, scope, table } from "./element_match_fixture.js";

/** The usage of the page: one `list` instance with one range. */
const list: readonly ComponentRangeRecord[] = [
  { id: "r-0", target: { kind: "instance", instanceKey: "list" } },
];
const listed = (layers: readonly ElementLayer[]) => table(layers, list);

/** A list item of the `list` instance's `ul`, session id 1, with its text. */
const item = (element: number, text: number, className = "item") =>
  layer(element, "li", 1, { region: "r-0", className, text });
const ul = layer(1, "ul", null, { region: "r-0", className: "items" });
const [apples, pears, plums] = [item(2, 101), item(3, 102), item(4, 103)];

/** The description of Pears, the second item, 40 pixels below the list's top. */
const described: ElementRef = {
  ...scope,
  owner: { kind: "instance", key: "list", copy: 0 },
  path: [0, 1],
  tag: "li",
  id: null,
  className: "item",
  text: 102,
  position: { x: 0, y: 40 },
};

/** One 40-pixel box at each place, by session id. */
function placed(places: Readonly<Record<number, readonly [number, number]>>) {
  const boxes = new Map<number, readonly Box[]>(
    Object.entries(places).map(([element, [x, y]]) => [
      Number(element),
      [{ x, y, width: 200, height: 40 }],
    ]),
  );
  return (element: number) => boxes.get(element);
}

test("a description at its path with the same details is an exact match", () => {
  assert.deepEqual(matchElement(described, listed([ul, apples, pears]), list), {
    kind: "exact",
    element: 3,
  });
});

test("a guess finds a moved, an edited, or a shifted element by its score", () => {
  const cases: readonly [string, readonly ElementLayer[]][] = [
    ["moved before its sibling", [ul, pears, apples, plums]],
    ["with a new class", [ul, apples, item(3, 102, "item done"), plums]],
    ["after an inserted item", [ul, item(5, 105), apples, pears, plums]],
  ];
  for (const [name, layers] of cases)
    assert.deepEqual(
      matchElement(described, listed(layers), list),
      { kind: "guess", element: 3 },
      name,
    );
});

test("a guess with changed text measures its candidates and scores their places", () => {
  const layers = listed([ul, apples, item(3, 104), plums]);
  const plan = planElementMatch(described, layers, list);
  assert.deepEqual(
    plan.kind === "measure" ? [...plan.elements].sort() : plan,
    [1, 2, 3, 4],
  );
  // Each item scores 5, and Pears 6 at its path. A place within 4 pixels of
  // the stored one gives 2 points, and within 32 pixels 1.
  const cases: readonly [x: number, plumsY: number, element: number | null][] =
    [
      [4, 70, 3],
      [5, 70, null],
      [32, 120, 3],
      [33, 120, null],
    ];
  for (const [x, plumsY, element] of cases)
    assert.deepEqual(
      matchElement(
        described,
        layers,
        list,
        placed({ 1: [0, 0], 2: [0, 0], 3: [x, 40], 4: [0, plumsY] }),
      ),
      element === null ? { kind: "unavailable" } : { kind: "guess", element },
      `Pears at ${x}, Plums at ${plumsY}`,
    );
  // Without a stored position, or without boxes, the place gives no points.
  assert.deepEqual(
    matchElement({ ...described, position: null }, layers, list),
    { kind: "unavailable" },
  );
  assert.deepEqual(matchElement(described, layers, list), {
    kind: "unavailable",
  });
});

test("a guess that would measure more than 64 elements scores no places", () => {
  // The list's `ul` and its items, Pears' text changed at its path.
  const many = (count: number) =>
    listed([
      ul,
      apples,
      item(3, 104),
      ...Array.from({ length: count - 2 }, (_, at) => item(10 + at, 200 + at)),
    ]);
  assert.equal(planElementMatch(described, many(63), list).kind, "measure");
  assert.deepEqual(planElementMatch(described, many(64), list), {
    kind: "unavailable",
  });
});

test("a removed element matches no sibling that differs in class and text", () => {
  const sale = { ...described, className: "item sale" };
  assert.deepEqual(planElementMatch(sale, listed([ul, apples, plums]), list), {
    kind: "unavailable",
  });
});

test("a guess needs the minimum score and the lead over the next score", () => {
  const ranges: readonly ComponentRangeRecord[] = [
    { id: "r-0", target: { kind: "root" } },
  ];
  const intro: ElementRef = {
    ...scope,
    owner: { kind: "root" },
    path: [0, 0],
    tag: "p",
    id: "intro",
    className: "lead",
    text: 300,
    position: null,
  };
  const div = layer(1, "div", null, { region: "r-0" });
  const p = (element: number, parent: number, fields: Partial<ElementLayer>) =>
    layer(element, "p", parent, {
      region: "r-0",
      id: "intro",
      className: "lead",
      text: 300,
      ...fields,
    });
  const section = layer(9, "section", 1, { region: "r-0" });
  const cases: readonly [string, readonly ElementLayer[], number | null][] = [
    // Text 5 and the same path 2 reach the minimum of 7.
    ["at the minimum", [div, p(2, 1, { id: "x", className: "y" })], 2],
    // The id 2, the class 2, and the same path 2 stay below it.
    ["below the minimum", [div, p(2, 1, { text: 301 })], null],
    // 9 against 8 at one differing index leads by 1.
    [
      "within the lead",
      [div, p(2, 1, { id: "x" }), p(3, 1, { id: "x" })],
      null,
    ],
    // 9 against 7 two indexes away leads by 2.
    [
      "at the lead",
      [div, p(2, 1, { id: "x" }), section, p(3, 9, { id: "x" })],
      2,
    ],
  ];
  for (const [name, layers, element] of cases)
    assert.deepEqual(
      matchElement(intro, table(layers, ranges), ranges),
      element === null ? { kind: "unavailable" } : { kind: "guess", element },
      name,
    );
});

test("a reference of an earlier release matches no element", () => {
  // A host passes back what it stored, which the types cannot check.
  const earlier = {
    ...scope,
    documentKey: "a".repeat(64),
    element: 3,
  } as unknown as ElementRef;
  assert.deepEqual(matchElement(earlier, listed([ul, apples, pears]), list), {
    kind: "unavailable",
  });
});
