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
    destination,
  },
} as const;
/**
 * The tree's state, as the shipped instance tree's usage holds it: waiting
 * or unavailable with nothing to count, or listed, with the frame's counts
 * and its rows: element rows, or component rows alone where the frame gives
 * no element details or while they load.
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
      required: ["status", "instances", "components", "rows"],
      properties: {
        status: { enum: ["elements", "components", "loading"] },
        instances: { type: "integer", minimum: 0 },
        components: { type: "integer", minimum: 0 },
        rows: { type: "array", items: row },
      },
    },
  ],
} as const;
/** A frame that the head names: its id, and its label. */
const frame = {
  type: "object",
  additionalProperties: false,
  required: ["id", "label"],
  properties: { id: text, label: text },
} as const;
const propSchema = {
  type: "object",
  additionalProperties: false,
  required: ["frames", "tree"],
  properties: {
    frames: { type: "array", minItems: 1, items: frame },
    tree,
    separator: flag,
    share: { type: "integer", minimum: 20, maximum: 80 },
  },
} as const;
export type LayersTreeProps = LibraryProps<typeof propSchema>;

/** The state of one frame's tree, which one builder makes from its nodes. */
export type LayersTreeState = LayersTreeProps["tree"];

/** One row of the tree, as the view draws it. */
export type LayersTreeRow = Extract<
  LayersTreeState,
  { rows: unknown }
>["rows"][number];

const { nodes, primaryLink, slotParagraph, toolbar } = WELCOME_LAYERS;

/** Welcome's Mobile · Light frame, which the samples of its page name. */
const MOBILE_LIGHT = [{ id: "mobile-light", label: "Mobile · Light" }];

/** Welcome's Mobile · Light frame at the tree's default depth. */
const welcome = {
  frames: MOBILE_LIGHT,
  tree: frameLayers(nodes, "elements"),
  separator: true,
} as const satisfies LayersTreeProps;

export const layersTree = defineComponent({
  ...libraryMetadata(
    "inspector",
    "layers-tree",
    "Layers tree",
    "The layers of one frame's page: its head with the frame and the count line, then a row for each open element, component, and slot.",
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
        frames: [{ id: "desktop-light", label: "Desktop · Light" }],
        tree: frameLayers(DEEP_LAYERS.nodes, "elements", {
          selected: DEEP_LAYERS.selected,
        }),
        separator: true,
      },
    },
    {
      slug: "sheet",
      title: "Phone sheet",
      props: { ...welcome, separator: false },
    },
  ],
});
