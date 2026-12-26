import { defineComponent } from "@mokly/mokly";

import { CANVAS_PAGES } from "../../canvas/parts/destinations.js";
import { keyChordOf } from "../keys/key_table.js";
import { libraryMetadata } from "../metadata.js";
import {
  destination,
  enumOptions,
  keyChord,
  text,
  type LibraryProps,
} from "../schemas.js";

import { PanelTabsView } from "./panel-tabs.view.js";

/**
 * The right panel's size steps, which set the size of the tabs: the floating
 * panel, the panel below the 73.75rem panel step, and the phone's panel
 * sheet.
 */
const step = { enum: ["wide", "narrow", "sheet"] } as const;
const propSchema = {
  type: "object",
  additionalProperties: false,
  required: ["tabs", "selected"],
  properties: {
    tabs: {
      type: "array",
      minItems: 1,
      maxItems: 8,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "label"],
        properties: { id: text, label: text, destination, keys: keyChord },
      },
    },
    /** The `id` of the selected tab. */
    selected: text,
    step,
    /** The `id` of the tab whose tooltip the pointer's hover shows. */
    hint: text,
  },
} as const;
export type PanelTabsProps = LibraryProps<typeof propSchema>;

const all = {
  tabs: [
    {
      id: "browse",
      label: "Browse",
      destination: CANVAS_PAGES.overview,
      keys: keyChordOf("browse"),
    },
    {
      id: "inspect",
      label: "Inspect",
      destination: CANVAS_PAGES.selection,
      keys: keyChordOf("inspect"),
    },
    {
      id: "changes",
      label: "Changes",
      destination: CANVAS_PAGES.changesCurrent,
      keys: keyChordOf("changes"),
    },
  ],
  selected: "browse",
} as const;

/**
 * Two tabs of a host after the shell's own, in the host's order. A host tab
 * opens no Canvas artboard, so it is a picture of itself.
 */
const hostTabs = [
  ...all.tabs,
  { id: "agent", label: "Agent", keys: ["A"] },
  { id: "review", label: "Review" },
] as const;

export const panelTabs = defineComponent({
  ...libraryMetadata(
    "panels",
    "panel-tabs",
    "Panel tabs",
    "The right panel's text tabs: Browse, Inspect on an entry that a reader can inspect, Changes on a changed entry, and then the tabs that a host adds. Tabs that pass the strip's width scroll sideways.",
  ),
  propSchema,
  props: all,
  controls: {
    selected: {
      kind: "select",
      label: "Selected tab",
      options: hostTabs.map(({ id, label }) => ({ label, value: id })),
    },
    step: {
      kind: "select",
      label: "Panel size",
      options: enumOptions(step),
    },
  },
  render: PanelTabsView,
  variants: [
    { slug: "changed", title: "Changed entry", props: all },
    {
      slug: "hover",
      title: "Inspect hovered",
      props: { ...all, hint: "inspect" },
    },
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
    {
      slug: "host-tabs",
      title: "Host tabs",
      props: { tabs: hostTabs, selected: "review", step: "wide" },
    },
    {
      slug: "host-tabs-narrow",
      title: "Host tabs below the panel step",
      props: { tabs: hostTabs, selected: "review", step: "narrow" },
    },
    {
      slug: "host-tabs-sheet",
      title: "Host tabs in the panel sheet",
      props: { tabs: hostTabs, selected: "review", step: "sheet" },
    },
    {
      slug: "host-tabs-overflow",
      title: "Host tabs past the width",
      props: { tabs: hostTabs, selected: "browse", step: "wide" },
    },
  ],
});
