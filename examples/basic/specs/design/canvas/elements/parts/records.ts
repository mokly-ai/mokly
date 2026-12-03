import { SUBJECTS } from "../../../parts/subjects.js";
import { CANVAS_PAGES } from "../../parts/destinations.js";
import {
  NO_SIDES,
  type CanvasElement,
  type ElementSource,
} from "../../parts/elements.js";
import { WELCOME_INSTANCES } from "../../parts/instance_records.js";
import {
  ACTION_PADDING,
  MOBILE_LIGHT,
  SKETCH_BORDER,
} from "../../parts/instances.js";

/*
 * The elements that the element states select, each on the phone frame of
 * its screen, with its box in that frame's sketch. Each name follows the
 * element map of the real example, as the Layers trees of
 * `../../parts/layer_screens.ts` do: Welcome and its Toolbar and Actions
 * render through React, and Invoice is an HTML screen.
 */

const {
  details: DETAILS,
  primary: PRIMARY,
  secondary: SECONDARY,
  toolbar: TOOLBAR,
} = WELCOME_INSTANCES;

/**
 * Where Welcome uses its own Action and its Toolbar, and where the Toolbar
 * uses its first Action, as the usage records of the built example give each
 * invocation, relative to the example.
 */
const USED_AT = {
  details: { kind: "invocation", path: "specs/catalogue.tsx", line: 49 },
  toolbar: { kind: "invocation", path: "specs/catalogue.tsx", line: 58 },
  primary: {
    kind: "invocation",
    path: "src/components/toolbar/toolbar.mokly.tsx",
    line: 27,
  },
} as const satisfies Record<string, ElementSource>;

/** The Toolbar's content box, inside its border and its padding. */
const TOOLBAR_CONTENT = {
  x: TOOLBAR.box.x + TOOLBAR.border.left + TOOLBAR.padding.left,
  width:
    TOOLBAR.box.width -
    TOOLBAR.border.left -
    TOOLBAR.border.right -
    TOOLBAR.padding.left -
    TOOLBAR.padding.right,
};

/** The Welcome elements that the element and Layers states select. */
export type WelcomeElementId =
  "actions" | "button" | "heading" | "link" | "paragraph" | "toolbar";

export const WELCOME_ELEMENTS: Readonly<
  Record<WelcomeElementId, CanvasElement>
> = {
  // The first Action's button, whose link the Action draws around its label.
  button: {
    tag: "a",
    classes: ["firna-view"],
    owner: { kind: "instance", instance: PRIMARY },
    frame: MOBILE_LIGHT,
    box: PRIMARY.box,
    border: PRIMARY.border,
    padding: PRIMARY.padding,
    source: USED_AT.primary,
    page: CANVAS_PAGES.elementSelected,
  },
  // The Toolbar's top element: its padded card.
  toolbar: {
    tag: "section",
    classes: ["example-toolbar"],
    owner: { kind: "instance", instance: TOOLBAR },
    frame: MOBILE_LIGHT,
    box: TOOLBAR.box,
    border: TOOLBAR.border,
    padding: TOOLBAR.padding,
    source: USED_AT.toolbar,
    page: CANVAS_PAGES.elementPath,
  },
  // The Toolbar's row of Actions, which a phone stacks across its content.
  actions: {
    tag: "div",
    classes: ["example-toolbar-actions"],
    owner: { kind: "instance", instance: TOOLBAR },
    frame: MOBILE_LIGHT,
    box: {
      x: TOOLBAR_CONTENT.x,
      y: PRIMARY.box.y,
      width: TOOLBAR_CONTENT.width,
      height: SECONDARY.box.y + SECONDARY.box.height - PRIMARY.box.y,
    },
    border: NO_SIDES,
    padding: NO_SIDES,
    source: USED_AT.toolbar,
    page: CANVAS_PAGES.elementPathActions,
  },
  // The View details Action's link, which the Action draws around its label.
  link: {
    tag: "a",
    classes: ["firna-view"],
    owner: { kind: "instance", instance: DETAILS },
    frame: MOBILE_LIGHT,
    box: DETAILS.box,
    border: DETAILS.border,
    padding: DETAILS.padding,
    source: USED_AT.details,
    page: CANVAS_PAGES.layersElement,
  },
  // Welcome's paragraph in the Toolbar's `children` slot, at the box that the
  // built sketch measures. The Toolbar holds it on the page, so it owns it,
  // and React slot content has no source line of its own, so its source
  // falls back to the line where Welcome uses the Toolbar.
  paragraph: {
    tag: "p",
    classes: [],
    owner: { kind: "instance", instance: TOOLBAR },
    frame: MOBILE_LIGHT,
    box: { x: 33, y: 230.875, width: 324, height: 18 },
    border: NO_SIDES,
    padding: NO_SIDES,
    source: USED_AT.toolbar,
    page: CANVAS_PAGES.layersSlot,
  },
  // Welcome's heading, outside every component, at the sketch's heading row.
  heading: {
    tag: "h1",
    classes: [],
    owner: { kind: "screen", title: "Welcome" },
    frame: MOBILE_LIGHT,
    box: { x: 20, y: 60.25, width: 350, height: 25.5 },
    border: NO_SIDES,
    padding: NO_SIDES,
    source: { kind: "screen", path: SUBJECTS.welcome.source },
    page: CANVAS_PAGES.elementOutside,
  },
};

/**
 * Invoice's button that pays it, which its HTML template authors at its own
 * line, outside every component: the sketch draws it as a depicted Action,
 * at the box that the built sketch measures below the invoice's lines.
 */
export const INVOICE_PAY: CanvasElement = {
  tag: "button",
  idAttribute: "pay-invoice",
  classes: ["invoice-pay"],
  owner: { kind: "screen", title: "Invoice" },
  frame: MOBILE_LIGHT,
  box: { x: 20, y: 231.375, width: 88, height: 26 },
  border: SKETCH_BORDER,
  padding: ACTION_PADDING,
  source: {
    kind: "template",
    path: SUBJECTS.invoice.source,
    line: 23,
  },
  page: CANVAS_PAGES.elementOutsideInvoice,
};
