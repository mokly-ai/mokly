/**
 * The owner of a description: one copy of an instance, the region that an
 * exact match needs, and the elements outside every region.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { ElementLayer } from "@mokly/frame";
import type { ComponentRangeRecord } from "@mokly/model";

import type { ElementRef } from "../src/host/types.js";
import { matchElement } from "../src/shell/element_match.js";

import { layer, scope, table } from "./element_match_fixture.js";

test("an owner names one copy of an instance, and a missing copy matches nothing", () => {
  const ranges: readonly ComponentRangeRecord[] = [
    { id: "r-0", target: { kind: "instance", instanceKey: "card" } },
    { id: "r-1", target: { kind: "instance", instanceKey: "card" } },
  ];
  const cards = table(
    [
      layer(1, "div", null, { region: "r-0", text: 201 }),
      layer(2, "div", null, { region: "r-1", text: 201 }),
    ],
    ranges,
  );
  const card: ElementRef = {
    ...scope,
    owner: { kind: "instance", key: "card", copy: 1 },
    path: [0],
    tag: "div",
    id: null,
    className: null,
    text: 201,
    position: null,
  };
  assert.deepEqual(matchElement(card, cards, ranges), {
    kind: "exact",
    element: 2,
  });
  const third: ElementRef = {
    ...card,
    owner: { kind: "instance", key: "card", copy: 2 },
  };
  assert.deepEqual(matchElement(third, cards, ranges), {
    kind: "unavailable",
  });
});

test("an exact match is an element of the owner region", () => {
  const ranges: readonly ComponentRangeRecord[] = [
    { id: "r-0", target: { kind: "instance", instanceKey: "card" } },
    { id: "r-1", target: { kind: "slot", slotKey: "body" } },
  ];
  const section = layer(1, "section", null, { region: "r-0" });
  const span = (element: number, region: string) =>
    layer(element, "span", 1, { region, text: 9 });
  const own: ElementRef = {
    ...scope,
    owner: { kind: "instance", key: "card", copy: 0 },
    path: [0, 1],
    tag: "span",
    id: null,
    className: null,
    text: 9,
    position: null,
  };
  const at = (...layers: readonly ElementLayer[]) =>
    matchElement(own, table(layers, ranges), ranges);
  assert.deepEqual(at(section, span(2, "r-1"), span(3, "r-0")), {
    kind: "exact",
    element: 3,
  });
  // The slot's equal `span` at the path is not the card's own.
  assert.deepEqual(at(section, span(4, "r-1"), span(2, "r-1")), {
    kind: "unavailable",
  });
});

test("a null owner names the elements outside every region from the children of body", () => {
  const header = layer(1, "header", null);
  const main = layer(2, "main", null);
  const paragraph = layer(3, "p", 2, { text: 400 });
  const outside: ElementRef = {
    ...scope,
    owner: null,
    path: [1, 0],
    tag: "p",
    id: null,
    className: null,
    text: 400,
    position: null,
  };
  assert.deepEqual(
    matchElement(outside, table([header, main, paragraph], []), []),
    { kind: "exact", element: 3 },
  );
  const banner = layer(4, "div", null);
  assert.deepEqual(
    matchElement(outside, table([banner, header, main, paragraph], []), []),
    { kind: "guess", element: 3 },
  );
});
