import { defineComponent } from "@mokly/mokly";

import { DEEP_LAYERS } from "../../canvas/parts/layer_components.js";
import { WELCOME_LAYERS } from "../../canvas/parts/layer_screens.js";
import { layerCounts, layerRows } from "../../canvas/parts/layers.js";
import { libraryMetadata } from "../metadata.js";
import {
  destination,
  enumOptions,
  flag,
  text,
  type LibraryProps,
} from "../schemas.js";

import { LayersTreeView } from "./layers-tree.view.js";

const status = {
  enum: ["elements", "components", "waiting", "unavailable"],
} as const;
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
const propSchema = {
  type: "object",
  additionalProperties: false,
  required: ["frame", "status", "rows"],
  properties: {
    frame: text,
    status,
    instances: { type: "integer", minimum: 0 },
    components: { type: "integer", minimum: 0 },
    rows: { type: "array", items: row },
    separator: flag,
    share: { type: "integer", minimum: 20, maximum: 80 },
  },
} as const;
export type LayersTreeProps = LibraryProps<typeof propSchema>;

/** One row of the tree, as the view draws it. */
export type LayersTreeRow = LayersTreeProps["rows"][number];

const { nodes, primaryLink, slotParagraph, toolbar } = WELCOME_LAYERS;
const counts = layerCounts(nodes);

/** Welcome's Mobile · Light frame at the tree's default depth. */
const welcome = {
  frame: "Mobile · Light",
  status: "elements",
  ...counts,
  rows: layerRows(nodes),
  separator: true,
} as const satisfies LayersTreeProps;

/** Own props hold only the keys that every saved variant sets. */
const own = {
  frame: welcome.frame,
  status: welcome.status,
  rows: welcome.rows,
  separator: true,
} as const satisfies LayersTreeProps;

export const layersTree = defineComponent({
  ...libraryMetadata(
    "inspector",
    "layers-tree",
    "Layers tree",
    "The layers of one frame's page at the top of Inspect: its head with the frame and the count line, then a row for each open element, component, and slot.",
  ),
  propSchema,
  props: own,
  controls: {
    status: { kind: "select", label: "Status", options: enumOptions(status) },
    separator: { kind: "boolean", label: "Separator" },
  },
  render: LayersTreeView,
  variants: [
    { slug: "default", title: "Nothing selected", props: welcome },
    {
      slug: "element",
      title: "Element selected",
      props: { ...welcome, rows: layerRows(nodes, { selected: primaryLink }) },
    },
    {
      slug: "slot",
      title: "Slot content selected",
      props: {
        ...welcome,
        rows: layerRows(nodes, { selected: slotParagraph }),
      },
    },
    {
      slug: "hover",
      title: "Row hover",
      props: { ...welcome, rows: layerRows(nodes, { hover: toolbar }) },
    },
    {
      slug: "components",
      title: "Element details unavailable",
      props: {
        ...welcome,
        status: "components",
        rows: layerRows(nodes, { componentsOnly: true, open: [toolbar] }),
      },
    },
    {
      slug: "waiting",
      title: "Waiting",
      props: { ...own, status: "waiting", rows: [] },
    },
    {
      slug: "unavailable",
      title: "Unavailable",
      props: { ...own, status: "unavailable", rows: [] },
    },
    {
      slug: "deep",
      title: "Deep rows",
      props: {
        frame: "Desktop · Light",
        status: "elements",
        ...layerCounts(DEEP_LAYERS.nodes),
        rows: layerRows(DEEP_LAYERS.nodes, { selected: DEEP_LAYERS.selected }),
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
