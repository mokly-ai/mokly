/**
 * Custom properties that a `@mokly/ui` stylesheet reads with a fallback,
 * because the host or the component sets them at run time. The design
 * palettes need not declare them. Each entry names who sets the property.
 */
export const COMPONENT_PARAMETERS = new Map([
  ["--mbk-indent", "each catalogue row sets its own indent"],
  ["--mbk-nav-width", "a resizable catalogue column sets its own width"],
  ["--mbk-person", "each part of presence sets the colour of its person"],
  [
    "--mbk-on-person",
    "each part of presence sets the ink on the colour of its person",
  ],
  [
    "--mbk-canvas-inset-top",
    "the Canvas layout's root sets the room of its compact entry bar",
  ],
  [
    "--mbk-canvas-inset-end",
    "the Canvas layout's root sets the room of its right panel",
  ],
  [
    "--mbk-canvas-inset-bottom",
    "the Canvas layout's root sets the room of its compact dock",
  ],
  [
    "--mbk-canvas-inset-start",
    "the Canvas layout's root sets the room of its catalogue",
  ],
  [
    "--mbk-comparison-canvas",
    "a comparison's host paints the canvas colour of each version",
  ],
  [
    "--mbk-layers-share",
    "the Layers tree writes its share of Inspect's split at each render: the reader's share or the starting share",
  ],
  [
    "--mokly-top-bar-inset-start",
    "a host insets the bar from its window buttons",
  ],
  [
    "--mokly-top-bar-inset-end",
    "a host insets the bar from its window buttons",
  ],
  [
    "--mbk-canvas-frame-scale",
    "the canvas frame sets the scale of its document",
  ],
  ["--mbk-selection-x", "a selection at a box sets the box's place"],
  ["--mbk-selection-y", "a selection at a box sets the box's place"],
  ["--mbk-selection-width", "a selection at a box sets the box's size"],
  ["--mbk-selection-height", "a selection at a box sets the box's size"],
  ["--mbk-selection-border", "a selection's redline sets its start"],
  ["--mbk-selection-padding", "a selection's redline sets its length"],
  ["--mbk-selection-ring", "each outline of other readers sets its place"],
  ["--mbk-selection-rings", "the selection of other readers sets its count"],
]);
