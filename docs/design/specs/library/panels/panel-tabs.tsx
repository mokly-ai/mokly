import { defineComponent } from "@mokly/mokly";

import { CANVAS_PAGES } from "../../canvas/parts/destinations.js";
import { libraryMetadata } from "../metadata.js";
import {
  destination,
  enumOptions,
  text,
  type LibraryProps,
} from "../schemas.js";

import { PanelTabsView } from "./panel-tabs.view.js";

const tab = { enum: ["browse", "inspect", "changes"] } as const;
const propSchema = {
  type: "object",
  additionalProperties: false,
  required: ["tabs", "selected"],
  properties: {
    tabs: {
      type: "array",
      minItems: 1,
      maxItems: 3,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "label"],
        properties: { id: tab, label: text, destination },
      },
    },
    selected: tab,
  },
} as const;
export type PanelTabsProps = LibraryProps<typeof propSchema>;

const all = {
  tabs: [
    { id: "browse", label: "Browse", destination: CANVAS_PAGES.overview },
    { id: "inspect", label: "Inspect", destination: CANVAS_PAGES.selection },
    {
      id: "changes",
      label: "Changes",
      destination: CANVAS_PAGES.changesCurrent,
    },
  ],
  selected: "browse",
} as const;

export const panelTabs = defineComponent({
  ...libraryMetadata(
    "panels",
    "panel-tabs",
    "Panel tabs",
    "The right panel's text tabs: Browse, Inspect on an entry that a reader can inspect, and Changes on a changed entry.",
  ),
  propSchema,
  props: all,
  controls: {
    selected: {
      kind: "select",
      label: "Selected tab",
      options: enumOptions(tab),
    },
  },
  render: PanelTabsView,
  variants: [
    { slug: "changed", title: "Changed entry", props: all },
    {
      slug: "unchanged",
      title: "Unchanged entry",
      props: {
        tabs: [
          {
            id: "browse",
            label: "Browse",
            destination: CANVAS_PAGES.unchanged,
          },
          { id: "inspect", label: "Inspect" },
        ],
        selected: "browse",
      },
    },
    {
      slug: "document",
      title: "Document",
      props: {
        tabs: [
          { id: "browse", label: "Browse", destination: CANVAS_PAGES.document },
          { id: "changes", label: "Changes" },
        ],
        selected: "browse",
      },
    },
  ],
});
