import { defineComponent } from "@mokly/mokly";

import { DEEP_LAYERS } from "../../canvas/parts/layer_components.js";
import { WELCOME_LAYERS } from "../../canvas/parts/layer_screens.js";
import { frameLayers } from "../../canvas/parts/layers.js";
import { libraryMetadata } from "../metadata.js";
import { destination, flag, text, type LibraryProps } from "../schemas.js";

import { LayersTreeView } from "./layers-tree.view.js";

const row = {
  type: "object",
  additionalProperties: false,
  required: ["kind", "depth", "name"],
  properties: {
    kind: { enum: ["component", "element", "slot"] },
    depth: { type: "integer", minimum: 0, maximum: 64 },
    name: text,
    detail: text,
    disclosure: { enum: ["open", "closed"] },
    state: { enum: ["selected", "hover"] },
    edited: flag,
    destination,
  },
} as const;
/**
 * The state of the current frame's tree: waiting or unavailable with nothing
 * to list, or listed, with its rows: element rows, or component rows alone
 * where the frame gives no element details or while they load.
 */
const tree = {
  anyOf: [
    {
      type: "object",
      additionalProperties: false,
      required: ["status"],
      properties: { status: { const: "waiting" } },
    },
    {
      type: "object",
      additionalProperties: false,
      required: ["status"],
      properties: { status: { const: "unavailable" } },
    },
    {
      type: "object",
      additionalProperties: false,
      required: ["status", "rows"],
      properties: {
        status: { enum: ["elements", "components", "loading"] },
        rows: { type: "array", items: row },
      },
    },
  ],
} as const;
/**
 * A frame that has a row: its id, its label, the glyph of its kind, and
 * whether the reader edited the props of the page or the variant on it.
 */
const frame = {
  type: "object",
  additionalProperties: false,
  required: ["id", "label", "kind"],
  properties: {
    id: text,
    label: text,
    kind: { enum: ["desktop", "mobile", "frame"] },
    edited: flag,
    destination,
  },
} as const;
const propSchema = {
  type: "object",
  additionalProperties: false,
  required: ["frames", "current", "tree"],
  properties: {
    /** The frames that the canvas shows, in its order. */
    frames: { type: "array", minItems: 1, items: frame },
    /** The id of the current frame, whose row holds the tree. */
    current: text,
    /** Whether the current frame itself is selected. */
    selected: flag,
    /** Whether the compact canvas shows the current frame alone. */
    alone: flag,
    /**
     * The frames of the compact frame picker while nothing is selected: the
     * compact form lists the picked one in the place of the current frame.
     */
    picks: { type: "array", minItems: 1, items: frame },
    tree,
    separator: flag,
    share: { type: "integer", minimum: 20, maximum: 80 },
  },
} as const;
export type LayersTreeProps = LibraryProps<typeof propSchema>;

/** One frame's row. */
export type LayersTreeFrame = LayersTreeProps["frames"][number];

/** The state of one frame's tree, which one builder makes from its nodes. */
export type LayersTreeState = LayersTreeProps["tree"];

/** One row of the tree, as the view draws it. */
export type LayersTreeRow = Extract<
  LayersTreeState,
  { rows: unknown }
>["rows"][number];

const { details, nodes, primaryLink, slotParagraph, toolbar } = WELCOME_LAYERS;

/** The four frames of a screen, in the order of the canvas. */
const FRAMES = [
  { id: "desktop-light", label: "Desktop · Light", kind: "desktop" },
  { id: "mobile-light", label: "Mobile · Light", kind: "mobile" },
  { id: "desktop-dark", label: "Desktop · Dark", kind: "desktop" },
  { id: "mobile-dark", label: "Mobile · Dark", kind: "mobile" },
] as const satisfies LayersTreeProps["frames"];

/** Welcome's Mobile · Light frame open at the tree's default depth. */
const welcome = {
  frames: FRAMES,
  current: "mobile-light",
  tree: frameLayers(nodes, "elements"),
  separator: true,
} as const satisfies LayersTreeProps;

export const layersTree = defineComponent({
  ...libraryMetadata(
    "inspector",
    "layers-tree",
    "Layers tree",
    "The frames that the canvas shows and the layers of their pages: a head with the frame count, a row for each frame, and under the current frame a row for each open element, component, and slot.",
  ),
  propSchema,
  props: welcome,
  controls: {
    separator: { kind: "boolean", label: "Separator" },
  },
  render: LayersTreeView,
  variants: [
    { slug: "default", title: "Nothing selected", props: welcome },
    {
      slug: "frame",
      title: "Frame selected",
      props: { ...welcome, selected: true },
    },
    {
      slug: "element",
      title: "Element selected",
      props: {
        ...welcome,
        tree: frameLayers(nodes, "elements", { selected: primaryLink }),
      },
    },
    {
      slug: "slot",
      title: "Slot content selected",
      props: {
        ...welcome,
        tree: frameLayers(nodes, "elements", { selected: slotParagraph }),
      },
    },
    {
      slug: "hover",
      title: "Row hover",
      props: {
        ...welcome,
        tree: frameLayers(nodes, "elements", { hover: toolbar }),
      },
    },
    {
      slug: "edited",
      title: "Edited props",
      props: {
        ...welcome,
        frames: FRAMES.map((frame) => ({ ...frame, edited: true })),
        tree: frameLayers(nodes, "elements", {
          selected: details,
          edited: [details, toolbar],
        }),
      },
    },
    {
      slug: "loading",
      title: "Element details loading",
      props: { ...welcome, tree: frameLayers(nodes, "loading") },
    },
    {
      slug: "components",
      title: "Element details unavailable",
      props: {
        ...welcome,
        tree: frameLayers(nodes, "components", { open: [toolbar] }),
      },
    },
    {
      slug: "waiting",
      title: "Waiting",
      props: { ...welcome, tree: frameLayers(nodes, "waiting") },
    },
    {
      slug: "unavailable",
      title: "Unavailable",
      props: { ...welcome, tree: frameLayers(nodes, "unavailable") },
    },
    {
      slug: "deep",
      title: "Deep rows",
      props: {
        frames: FRAMES,
        current: "desktop-light",
        tree: frameLayers(DEEP_LAYERS.nodes, "elements", {
          selected: DEEP_LAYERS.selected,
        }),
        separator: true,
      },
    },
    {
      slug: "sheet",
      title: "Phone sheet",
      props: { ...welcome, frames: [FRAMES[1]], separator: false },
    },
  ],
});
