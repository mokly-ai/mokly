import { defineComponent } from "@mokly/mokly";

import { CANVAS_PAGES } from "../../canvas/parts/destinations.js";
import { libraryMetadata } from "../metadata.js";
import {
  destination,
  enumOptions,
  flag,
  text,
  type LibraryProps,
} from "../schemas.js";

import { PhoneDockView } from "./phone-dock.view.js";

const propSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    tab: { enum: ["browse", "inspect", "changes", "host"] },
    /** The label of the host tab that the dock names while `tab` is `host`. */
    hostLabel: text,
    zoom: { type: "integer", minimum: 1, maximum: 800 },
    catalogueDestination: destination,
    tabDestination: destination,
    fitDestination: destination,
    /**
     * The Keyboard shortcuts button, which the dock of a narrow window on a
     * computer holds and a phone's dock does not.
     */
    keys: flag,
    keysDestination: destination,
  },
} as const;
/** The host tab's icon, which the host gives as its own content. */
const slots = ["hostIcon"] as const;
export type PhoneDockProps = LibraryProps<typeof propSchema, typeof slots>;

/** Own props hold only the keys that every saved variant sets. */
const base = { catalogueDestination: CANVAS_PAGES.catalogue } as const;
const browse = {
  ...base,
  tab: "browse",
  zoom: 72,
  fitDestination: CANVAS_PAGES.overview,
} as const;
/** The dock of a selection, whose tab opens the Inspect sheet. */
const inspect = {
  ...base,
  tab: "inspect",
  zoom: 72,
  tabDestination: CANVAS_PAGES.sections,
} as const;
/**
 * The dock while a host tab is the selected tab, here the first of two. It
 * names that tab alone. No Canvas artboard shows a host tab's sheet, so the
 * tab is a picture of itself.
 */
const host = { ...base, tab: "host", hostLabel: "Agent", zoom: 72 } as const;

/** A host's sample icon: a spark, in the dock's 19px glyph box. */
const sampleHostIcon = (
  <svg
    aria-hidden="true"
    className="cv-glyph"
    fill="none"
    height={19}
    stroke="currentColor"
    strokeLinejoin="round"
    strokeWidth={1.5}
    viewBox="0 0 16 16"
    width={19}
  >
    <path d="M8 1.8c.5 3.2 2 4.7 6.2 6.2-4.2 1.5-5.7 3-6.2 6.2-.5-3.2-2-4.7-6.2-6.2C6 6.5 7.5 5 8 1.8z" />
  </svg>
);

export const phoneDock = defineComponent({
  ...libraryMetadata(
    "panels",
    "phone-dock",
    "Phone dock",
    "The phone's floating dock: Catalogue, the right panel's current tab, also a host's tab, and Fit.",
  ),
  propSchema,
  props: base,
  slots,
  controls: {
    tab: {
      kind: "select",
      label: "Current tab",
      options: enumOptions(propSchema.properties.tab),
    },
  },
  render: PhoneDockView,
  variants: [
    { slug: "browse", title: "Browse", props: browse },
    { slug: "inspect", title: "Inspect", props: inspect },
    {
      slug: "host",
      title: "Host tab",
      props: host,
      slots: { hostIcon: sampleHostIcon },
    },
    {
      slug: "keys",
      title: "Narrow window",
      props: { ...browse, keys: true, keysDestination: CANVAS_PAGES.keySheet },
    },
    {
      slug: "home",
      title: "Nothing selected",
      props: base,
    },
  ],
});
