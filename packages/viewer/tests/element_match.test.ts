import assert from "node:assert/strict";
import { test } from "node:test";

import type { ElementLayer } from "@mokly/frame";
import type { ComponentRangeRecord } from "@mokly/model";

import type { ElementRef } from "../src/host/types.js";
import { matchElement } from "../src/shell/element_match.js";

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

/** The description of Pears, the second item in the list. */
const described: ElementRef = {
  ...scope,
  owner: { kind: "instance", key: "list", copy: 0 },
  path: [0, 1],
  tag: "li",
  id: null,
  className: "item",
  text: 102,
};

test("a description at its path with the same details is an exact match", () => {
  const layers = listed([ul, apples, pears]);
  const storedIn030 = { ...described, position: { x: 0, y: 40 } };
  assert.deepEqual(matchElement(described, layers, list), {
    kind: "exact",
    element: 3,
  });
  assert.deepEqual(matchElement(storedIn030, layers, list), {
    kind: "exact",
    element: 3,
  });
});

test("a guess finds a moved, an edited, or a shifted element by its score", () => {
  const cases: readonly [string, readonly ElementLayer[]][] = [
    // Pears scores 10 against 6 when it moves one index.
    ["moved before its sibling", [ul, pears, apples, plums]],
    // A class change leaves Pears with 9 against 5.
    ["with a new class", [ul, apples, item(3, 102, "item done"), plums]],
    // Pears scores 10 against 6 after the insert.
    ["after an inserted item", [ul, item(5, 105), apples, pears, plums]],
  ];
  for (const [name, layers] of cases)
    assert.deepEqual(
      matchElement(described, listed(layers), list),
      { kind: "guess", element: 3 },
      name,
    );
});

test("a row with changed text among equal siblings is unavailable", () => {
  const layers = listed([ul, apples, item(3, 104), plums]);
  // Pears scores 6, only 1 more than Apples and Plums.
  assert.deepEqual(matchElement(described, layers, list), {
    kind: "unavailable",
  });
});

test("a removed element matches no sibling that differs in class and text", () => {
  const sale = { ...described, className: "item sale" };
  assert.deepEqual(matchElement(sale, listed([ul, apples, plums]), list), {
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
    // Text 5 and the same path 2 give 7.
    ["above the minimum", [div, p(2, 1, { id: "x", className: "y" })], 2],
    // The id 2, the class 2, and the same path 2 give the minimum of 6.
    ["at the minimum", [div, p(2, 1, { text: 301 })], 2],
    // One differing index takes one point away, so the score is 5.
    ["below the minimum", [div, section, p(2, 1, { text: 301 })], null],
    // 9 against 8 at one differing index leads by 1.
    [
      "within the lead",
      [div, p(2, 1, { id: "x" }), p(3, 1, { id: "x" })],
      null,
    ],
    // One differing index and one extra level give 9 against 7, a lead of 2.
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

test("a candidate loses one path point for each level above or below the described path, down to 0", () => {
  const ranges: readonly ComponentRangeRecord[] = [
    { id: "r-0", target: { kind: "root" } },
  ];
  // The second child of the root's first top element.
  const intro: ElementRef = {
    ...scope,
    owner: { kind: "root" },
    path: [0, 1],
    tag: "p",
    id: "intro",
    className: "lead",
    text: 300,
  };
  const node = (
    element: number,
    tag: string,
    parent: number | null,
    fields: Partial<ElementLayer> = {},
  ) =>
    layer(element, tag, parent, {
      region: "r-0",
      text: tag === "p" ? 300 : 0,
      ...fields,
    });
  // A `p` with the description's `id` and `class`, and other text.
  const styled = { id: "intro", className: "lead", text: 301 };
  // A `p` with each of the description's details.
  const equal = { id: "intro", className: "lead" };
  const below = (fields?: Partial<ElementLayer>) => [
    node(1, "div", null),
    node(2, "div", 1),
    node(3, "div", 1),
    node(4, "p", 3, fields),
  ];
  const cases: readonly [string, readonly ElementLayer[], number | null][] = [
    // Text 5 and one path point give the minimum of 6.
    ["above, at the path [0]", [node(1, "p", null)], 1],
    ["below, at the path [0, 1, 0]", below(), 4],
    // The id 2, the class 2, and one path point give 5.
    ["above, with other text", [node(1, "p", null, styled)], null],
    ["below, with other text", below(styled), null],
    // Text 5 gives 5, as one level less and one differing index leave no
    // path point.
    [
      "above, at the path [1]",
      [node(1, "div", null), node(2, "p", null)],
      null,
    ],
    // The details give each `p` 9. The `p` at [0, 0] differs at one index
    // for 1 path point, and the `p` at [0, 1, 0, 0, 0] three levels below
    // for no path point, never fewer, so it trails by 1.
    [
      "at the path [0, 0], with an equal `p` three levels below",
      [
        node(1, "div", null),
        node(2, "p", 1, equal),
        node(3, "div", 1),
        node(4, "div", 3),
        node(5, "div", 4),
        node(6, "p", 5, equal),
      ],
      null,
    ],
  ];
  for (const [name, layers, element] of cases)
    assert.deepEqual(
      matchElement(intro, table(layers, ranges), ranges),
      element === null ? { kind: "unavailable" } : { kind: "guess", element },
      name,
    );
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
