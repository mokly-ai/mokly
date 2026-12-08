/**
 * The state marks of the drawn publication pills. Each state takes its own
 * glyph, a check for ready, a clock for publishing, an alert for failed and a
 * dash for none, and the compact pill draws the same mark as the full pill,
 * where it stands in for the state's words. The rest of the bar is checked in
 * `viewer-bar.test.ts`.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { parse } from "parse5";
import type { DefaultTreeAdapterMap } from "parse5";

import { screenFile } from "./catalogue-paths";
import { attribute, byClass, elements } from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";

type Node = DefaultTreeAdapterMap["node"];

/** The one element of a class inside a part, or a failure naming it. */
function one(node: Node, className: string, where: string): Element {
  const [found, ...more] = byClass(node, className);
  assert.ok(found, where + ": no " + className);
  assert.equal(more.length, 0, where + ": more than one " + className);
  return found;
}

/** A mark's shape: the outline of each part of its glyph, without colour. */
function shape(mark: Element): string {
  return elements(mark, (node) => node.tagName !== "svg")
    .map((part) =>
      [part.tagName, "d", "cx", "cy", "r", "x1", "y1", "x2", "y2"]
        .map((name, index) => (index === 0 ? name : attribute(part, name)))
        .filter((value) => value !== undefined)
        .join(" "),
    )
    .join("|");
}

/** The drawings whose pill shows each state, with both bars drawn. */
const drawings = {
  ready: "product/viewer/standalone",
  publishing: "product/viewer/standalone/uploading",
  failed: "product/viewer/standalone/failed",
  none: "product/viewer/standalone/publish",
} as const;

test("each drawn state has its own mark, the same in the full and the compact pill", () => {
  const shapes = new Set<string>();
  for (const [state, id] of Object.entries(drawings)) {
    const drawn = parse(
      readFileSync(screenFile(id, "desktop", "light"), "utf8"),
    );
    const pills = byClass(drawn, "fo-canvas-pill");
    // The full pill draws the mark in its state part; the compact pill draws
    // it in its mark slot and has no state part.
    const full = pills.flatMap((pill) => byClass(pill, "fo-top-state"));
    const compact = pills.flatMap((pill) =>
      byClass(pill, "fo-canvas-pill-mark"),
    );
    assert.equal(full.length, 1, state + " full pill");
    assert.equal(compact.length, 1, state + " compact pill");
    const fullShape = shape(one(full[0] as Node, "fo-state-mark", state));
    const compactShape = shape(one(compact[0] as Node, "fo-state-mark", state));
    assert.ok(fullShape.length > 0, state + " draws a glyph");
    assert.equal(compactShape, fullShape, state);
    shapes.add(fullShape);
  }
  assert.equal(shapes.size, Object.keys(drawings).length);
});
