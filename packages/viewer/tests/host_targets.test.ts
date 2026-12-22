import assert from "node:assert/strict";
import { test } from "node:test";

import type { ViewerMarker } from "../src/host/types.js";
import {
  readElementRef,
  readMarkerTargets,
} from "../src/shell/host_targets.js";

import { scope } from "./element_match_fixture.js";

const element = {
  ...scope,
  owner: { kind: "slot", key: "body", copy: 1 },
  path: [0, 2],
  tag: "li",
  id: null,
  className: "item",
  text: 102,
} as const;
const instance = { ...scope, stepIndex: 2, key: "a".repeat(64) } as const;

test("a stored element description keeps only the fields of the contract", () => {
  assert.deepEqual(
    readElementRef({
      ...element,
      owner: { ...element.owner, label: "Body" },
      position: { x: 0, y: 40 },
      key: "host",
    }),
    element,
  );
  assert.deepEqual(readElementRef({ ...element, stepIndex: 0, owner: null }), {
    ...element,
    stepIndex: 0,
    owner: null,
  });
  assert.deepEqual(
    readElementRef({ ...element, owner: { kind: "root", key: "host" } }),
    { ...element, owner: { kind: "root" } },
  );
});

test("a stored value with a bad or missing field is no element description", () => {
  const { tag: _tag, ...untagged } = element;
  const sparse: number[] = [];
  sparse[1] = 2;
  const values: Record<string, unknown> = {
    "not an object": 7,
    "a reference of an earlier release": {
      ...scope,
      documentKey: "a".repeat(64),
      element: 3,
    },
    screenPath: { ...element, screenPath: 1 },
    stepIndex: { ...element, stepIndex: "0" },
    viewport: { ...element, viewport: "tablet" },
    colorScheme: { ...element, colorScheme: null },
    "owner kind": { ...element, owner: { ...element.owner, kind: "page" } },
    "owner key": { ...element, owner: { ...element.owner, key: 1 } },
    "owner copy": { ...element, owner: { ...element.owner, copy: -1 } },
    "owner value": { ...element, owner: "root" },
    path: { ...element, path: { 0: 0, length: 1 } },
    "empty path": { ...element, path: [] },
    "path index": { ...element, path: [0, 1.5] },
    "path hole": { ...element, path: sparse },
    tag: untagged,
    id: { ...element, id: 1 },
    className: { ...element, className: ["item"] },
    text: { ...element, text: "102" },
    "negative text digest": { ...element, text: -1 },
    "fractional text digest": { ...element, text: 1.5 },
    "large text digest": { ...element, text: 2 ** 32 },
  };
  for (const [name, value] of Object.entries(values))
    assert.equal(readElementRef(value), undefined, name);
});

test("a marker entry gives a checked target, and a bad one keeps its place without a target", () => {
  const markers = [
    { id: "element", element, content: null },
    { id: "instance", instance: { ...instance, label: "host" }, content: null },
    { id: "bad key", instance: { ...instance, key: 1 }, content: null },
    { id: "bad scope", instance: { ...instance, viewport: 1 }, content: null },
    { id: "no target", content: null },
    null,
    null,
    { instance, content: null },
    { id: { toString: null }, instance, content: null },
    { id: 7, element, content: null },
  ] as unknown as readonly ViewerMarker[];
  // An entry without a text id repeats no id.
  assert.deepEqual(readMarkerTargets(markers), {
    list: [
      { id: "element", element },
      { id: "instance", instance },
      { id: "bad key", unavailable: true },
      { id: "bad scope", unavailable: true },
      { id: "no target", unavailable: true },
      ...Array.from({ length: 5 }, () => ({ id: "", unavailable: true })),
    ],
    uniqueIds: true,
  });
  assert.equal(
    readMarkerTargets([markers[0]!, { ...markers[1]!, id: "element" }])
      .uniqueIds,
    false,
  );
});
