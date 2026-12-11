import assert from "node:assert/strict";
import { test } from "node:test";

import type { Box, ElementLayer } from "@mokly/frame";
import type { ComponentRangeRecord } from "@mokly/model";

import type { ElementRef } from "../src/host/types.js";
import { matchElement, planElementMatch } from "../src/shell/element_match.js";

import { EMPTY_TEXT, layer, scope, table } from "./element_match_fixture.js";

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

test("a candidate one level above or below the described path loses one path point", () => {
  const ranges: readonly ComponentRangeRecord[] = [
    { id: "r-0", target: { kind: "root" } },
  ];
  // The second element of the root's first top element, 20 pixels right of
  // the owner box's corner.
  const intro: ElementRef = {
    ...scope,
    owner: { kind: "root" },
    path: [0, 1],
    tag: "p",
    id: "intro",
    className: "lead",
    text: 300,
    position: { x: 20, y: 0 },
  };
  const node = (element: number, tag: string, parent: number | null) =>
    layer(element, tag, parent, {
      region: "r-0",
      text: tag === "p" ? 300 : 0,
    });
  const cases: readonly [string, readonly ElementLayer[], number][] = [
    ["above, at the path [0]", [node(1, "p", null)], 1],
    [
      "below, at the path [0, 1, 0]",
      [
        node(1, "div", null),
        node(2, "div", 1),
        node(3, "div", 1),
        node(4, "p", 3),
      ],
      4,
    ],
  ];
  // Only the text gives points, 5. One path point gives 6, below the
  // minimum of 7, and a place within 32 pixels gives the seventh.
  const boxes = placed({ 1: [0, 0], 2: [0, 0], 3: [0, 0], 4: [0, 0] });
  for (const [name, layers, element] of cases) {
    const listed = table(layers, ranges);
    assert.deepEqual(
      [
        matchElement({ ...intro, position: null }, listed, ranges),
        matchElement(intro, listed, ranges, boxes),
      ],
      [{ kind: "unavailable" }, { kind: "guess", element }],
      name,
    );
  }
});

/**
 * A chain of `depth` nested `div`s whose deepest one has the `id` `last`,
 * with a count of the reads of each layer's parent.
 */
function countedChain(depth: number) {
  const layers = Array.from({ length: depth }, (_, at) =>
    layer(at + 1, "div", at === 0 ? null : at, {
      region: "r-0",
      id: at === depth - 1 ? "last" : null,
    }),
  );
  const listed = table(layers, [{ id: "r-0", target: { kind: "root" } }]);
  const reads = { parents: 0 };
  const parents = new Proxy(listed.parents, {
    get(target, key) {
      if (typeof key === "string" && /^\d+$/.test(key)) reads.parents++;
      return Reflect.get(target, key);
    },
  });
  return { layers: { ...listed, parents }, reads };
}

test("a guess reads each layer's parent a fixed number of times, however deep the page", () => {
  const ranges: readonly ComponentRangeRecord[] = [
    { id: "r-0", target: { kind: "root" } },
  ];
  // The deepest `div`, whose class the page removed, so the guess scores
  // every `div`. It scores 9, and the `div` above it 6.
  const deepest = (depth: number): ElementRef => ({
    ...scope,
    owner: { kind: "root" },
    path: Array.from({ length: depth }, () => 0),
    tag: "div",
    id: "last",
    className: "old",
    text: EMPTY_TEXT,
    position: null,
  });
  const [small, large] = [50, 200].map((depth) => {
    const { layers, reads } = countedChain(depth);
    return {
      match: matchElement(deepest(depth), layers, ranges),
      reads: reads.parents,
    };
  });
  assert.deepEqual(
    [small!.match, large!.match],
    [
      { kind: "guess", element: 50 },
      { kind: "guess", element: 200 },
    ],
  );
  assert.ok(small!.reads > 0);
  assert.ok(
    large!.reads <= 4.5 * small!.reads,
    `${large!.reads} parent reads at four times the depth of ${small!.reads}`,
  );
});
