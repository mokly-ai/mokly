/** Layers and their table for the tests of element descriptions. */

import assert from "node:assert/strict";

import type { ElementLayer } from "@mokly/frame";
import type { ComponentRangeRecord } from "@mokly/model";

import { frameLayers, type FrameLayers } from "../src/shell/frame_layers.js";

/** The own-text digest of an element without own text. */
export const EMPTY_TEXT = 2166136261;

/** The scope of every description of these tests. */
export const scope = {
  screenPath: "home",
  viewport: "desktop",
  colorScheme: "light",
} as const;

/** An HTML layer outside every region, with no `id`, `class`, or text. */
export function layer(
  element: number,
  tag: string,
  parent: number | null,
  fields: Partial<ElementLayer> = {},
): ElementLayer {
  return {
    element,
    tag,
    namespace: "html",
    parent,
    region: null,
    id: null,
    className: null,
    text: EMPTY_TEXT,
    ...fields,
  };
}

/** The table of a list of these layers against the ranges of a usage. */
export function table(
  layers: readonly ElementLayer[],
  ranges: readonly ComponentRangeRecord[],
): FrameLayers {
  const listed = frameLayers({ layers, places: [] }, ranges);
  assert.ok(listed);
  return listed;
}
