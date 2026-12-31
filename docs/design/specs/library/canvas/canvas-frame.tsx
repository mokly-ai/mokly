import { defineComponent } from "@mokly/mokly";

import { COMPONENT_DOCUMENTS } from "../../canvas/parts/set_sketches.js";
import { MiniAction } from "../../parts/mini_action.js";
import { MiniWelcome } from "../../parts/mini_screens.js";
import { libraryMetadata } from "../metadata.js";
import {
  destination,
  enumOptions,
  flag,
  text,
  type LibraryProps,
} from "../schemas.js";

import { CanvasFrameView } from "./canvas-frame.view.js";

/**
 * A frame's nominal width or height in CSS pixels: a component's frame takes
 * its document's measured size, which can hold fractions of a pixel.
 */
const length = { type: "number", minimum: 1, maximum: 4000 } as const;
const propSchema = {
  type: "object",
  additionalProperties: false,
  required: ["kind", "scheme", "label", "width", "height", "zoom"],
  properties: {
    kind: { enum: ["desktop", "mobile", "component", "document"] },
    scheme: { enum: ["light", "dark"] },
    label: text,
    entry: text,
    width: length,
    height: length,
    zoom: { type: "number", minimum: 0.05, maximum: 4 },
    compare: { enum: ["overlay", "difference", "swipe"] },
    side: { enum: ["before", "after"] },
    variant: text,
    selected: flag,
    step: { type: "integer", minimum: 1, maximum: 99 },
    screenDestination: destination,
    description: text,
    lightOnly: flag,
    dimmed: flag,
    late: { enum: ["kept", "empty"] },
    liveFailed: destination,
  },
} as const;
const slots = ["children", "before", "overlay"] as const;
export type CanvasFrameProps = LibraryProps<typeof propSchema, typeof slots>;

const desktop = {
  kind: "desktop",
  scheme: "light",
  label: "Desktop · Light",
  width: 1280,
  height: 800,
  zoom: 0.25,
} as const;

export const canvasFrame = defineComponent({
  ...libraryMetadata(
    "canvas",
    "canvas-frame",
    "Canvas frame",
    "One view of an entry on the canvas: a bare frame with its label and size, scaled by the zoom, which shows both versions in a comparison. A use case's step frame adds the step's number, a link to its screen and its description. While another frame is active, the frame dims. A late frame, whose page is not ready one second after its load starts, dims the page that it still shows and holds Loading… in its middle, or the note alone before its first page. A frame whose live screen did not start keeps its static page clear and holds a note with Try again at its bottom.",
  ),
  propSchema,
  props: desktop,
  slots,
  controls: {
    label: { kind: "text", label: "Label" },
    scheme: {
      kind: "select",
      label: "Scheme",
      options: enumOptions(propSchema.properties.scheme),
    },
    zoom: {
      kind: "number",
      label: "Zoom",
      minimum: 0.05,
      maximum: 4,
      step: 0.01,
    },
    selected: { kind: "boolean", label: "Selected" },
    dimmed: { kind: "boolean", label: "Dimmed" },
    late: {
      kind: "select",
      label: "Late",
      options: enumOptions(propSchema.properties.late),
    },
  },
  render: CanvasFrameView,
  variants: [
    {
      slug: "desktop-light",
      title: "Desktop · Light",
      props: desktop,
      slots: { children: <MiniWelcome inert revised /> },
    },
    {
      slug: "mobile-dark",
      title: "Mobile · Dark",
      props: {
        kind: "mobile",
        scheme: "dark",
        label: "Mobile · Dark",
        entry: "welcome",
        width: 390,
        height: 844,
        zoom: 0.4,
      },
      slots: { children: <MiniWelcome compact inert revised /> },
    },
    {
      slug: "dimmed",
      title: "Dimmed",
      props: {
        kind: "mobile",
        scheme: "dark",
        label: "Mobile · Dark",
        width: 390,
        height: 844,
        zoom: 0.4,
        dimmed: true,
      },
      slots: { children: <MiniWelcome compact inert revised /> },
    },
    {
      slug: "late",
      title: "Late",
      props: { ...desktop, late: "kept" },
      slots: { children: <MiniWelcome inert revised /> },
    },
    {
      slug: "late-first-load",
      title: "Late · First load",
      props: {
        kind: "mobile",
        scheme: "dark",
        label: "Mobile · Dark",
        width: 390,
        height: 844,
        zoom: 0.4,
        late: "empty",
      },
    },
    {
      slug: "live-failed",
      title: "Live screen did not start",
      props: {
        kind: "mobile",
        scheme: "light",
        label: "Mobile · Light",
        width: 390,
        height: 844,
        zoom: 0.4,
        liveFailed: "app/viewer/overview",
      },
      slots: { children: <MiniWelcome compact inert revised /> },
    },
    {
      slug: "component",
      title: "Component",
      props: {
        kind: "component",
        scheme: "light",
        label: "Default · Light",
        ...COMPONENT_DOCUMENTS.actionDefault,
        zoom: 1,
      },
      slots: { children: <MiniAction variant="default" /> },
    },
    {
      slug: "document",
      title: "Reading frame",
      props: {
        kind: "document",
        scheme: "light",
        label: "payment-terms.md",
        width: 720,
        height: 480,
        zoom: 0.45,
      },
      slots: {
        children: (
          <div className="mbk-shot">
            <div className="mbk-shot-pad">
              <h2>Payment terms</h2>
              <p>
                When an invoice is due, and what a customer sees once it is
                late.
              </p>
            </div>
          </div>
        ),
      },
    },
    {
      slug: "swipe",
      title: "Swipe",
      props: { ...desktop, compare: "swipe" },
      slots: {
        before: <MiniWelcome inert />,
        children: <MiniWelcome inert revised />,
      },
    },
    {
      slug: "before",
      title: "Side by side · Before",
      props: { ...desktop, side: "before" },
      slots: { children: <MiniWelcome inert /> },
    },
  ],
});
