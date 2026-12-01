import { SUBJECTS } from "../../../parts/subjects.js";
import { COMPONENT_IDENTITIES } from "../../parts/component_identity.js";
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
  instanceLabel,
} from "../../parts/instances.js";

/*
 * The elements that the element states select, each on the phone frame of
 * its screen, with its box in that frame's sketch. Each name, path, and child
 * follows the element map of the real example: Welcome and its Toolbar and
 * Actions render through React, and Invoice is an HTML screen.
 */

const {
  primary: PRIMARY,
  secondary: SECONDARY,
  toolbar: TOOLBAR,
} = WELCOME_INSTANCES;

/**
 * Where Welcome uses its Toolbar, and where the Toolbar uses its first
 * Action, as the usage records of the built example give each invocation,
 * relative to the example.
 */
const USED_AT = {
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

/** The Welcome elements that the element states select. */
export type WelcomeElementId = "actions" | "button" | "heading" | "toolbar";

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
    path: [{ kind: "element", name: COMPONENT_IDENTITIES.action.root }],
    children: [{ kind: "element", name: "div.firna-text" }],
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
    path: [],
    children: [
      { kind: "element", name: "h2" },
      { kind: "element", name: "div" },
      {
        kind: "element",
        name: "div.example-toolbar-actions",
        to: CANVAS_PAGES.elementPathActions,
      },
    ],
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
    path: [
      {
        kind: "element",
        name: COMPONENT_IDENTITIES.toolbar.root,
        to: CANVAS_PAGES.elementPath,
      },
    ],
    children: [PRIMARY, SECONDARY].map((instance) => ({
      kind: "instance" as const,
      name: instanceLabel(instance),
      to: instance.page,
    })),
    source: USED_AT.toolbar,
    page: CANVAS_PAGES.elementPathActions,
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
    path: [
      { kind: "element", name: "main.example-screen" },
      { kind: "element", name: "header.example-head" },
    ],
    children: [],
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
  path: [{ kind: "element", name: "main.invoice" }],
  children: [],
  source: {
    kind: "template",
    path: SUBJECTS.invoice.source,
    line: 23,
  },
  page: CANVAS_PAGES.elementOutsideInvoice,
};
