import { COMPONENT_IDENTITIES } from "./component_identity.js";
import { CANVAS_PAGES } from "./destinations.js";
import { DETAILS_INSTANCES, WELCOME_INSTANCES } from "./instance_records.js";
import type { CanvasInstance } from "./instances.js";
import {
  layerComponent,
  layerElement,
  layerSlot,
  type LayerNode,
} from "./layers.js";

/*
 * The Layers trees of the depicted screens' phone frames. Welcome's and
 * Details' follow the element maps and the usage records of the example's
 * static build: the renderer's two wrappers, the screen's `main`, and each
 * component region with its slot content. Invoice is an HTML screen of the
 * depicted catalogue alone, so its tree follows its sketch and the template
 * line that its pay button's record names.
 */

/**
 * An Action in a screen: its row above its wrapper, its link, and the link's
 * text. The link opens the artboard that shows it selected, where one
 * exists.
 */
function action(
  instance: CanvasInstance,
  link?: LayerNode,
): { node: LayerNode; link: LayerNode } {
  const anchor =
    link ?? layerElement("a.firna-view", [layerElement("div.firna-text")]);
  return {
    node: layerComponent(instance, [
      layerElement(COMPONENT_IDENTITIES.action.root, [anchor]),
    ]),
    link: anchor,
  };
}

/**
 * A Toolbar in a screen: its section with its title, the box that holds the
 * paragraph that the screen passes into its `children` slot, and its row of
 * Actions.
 */
function toolbar(
  instance: CanvasInstance,
  parts: {
    writer: string;
    actions: readonly LayerNode[];
    section?: CanvasInstance["page"];
    row?: CanvasInstance["page"];
    paragraph?: CanvasInstance["page"];
  },
) {
  const paragraph = layerElement("p", [], parts.paragraph);
  const slot = layerSlot("children", parts.writer, [paragraph]);
  const row = layerElement(
    "div.example-toolbar-actions",
    parts.actions,
    parts.row,
  );
  const section = layerElement(
    COMPONENT_IDENTITIES.toolbar.root,
    [layerElement("h2"), layerElement("div", [slot]), row],
    parts.section,
  );
  return {
    node: layerComponent(instance, [section]),
    section,
    row,
    slot,
    paragraph,
  };
}

/** The renderer's two wrappers around a React screen's `main`. */
function rendered(main: LayerNode): LayerNode[] {
  return [layerElement("div", [layerElement("div", [main])])];
}

/** Welcome's tree, and the rows that the Canvas states select. */
function welcomeLayers() {
  const { details, primary, secondary, toolbar: bar } = WELCOME_INSTANCES;
  const own = action(
    details,
    layerElement(
      "a.firna-view",
      [layerElement("div.firna-text")],
      CANVAS_PAGES.layersElement,
    ),
  );
  const first = action(
    primary,
    layerElement(
      "a.firna-view",
      [layerElement("div.firna-text")],
      CANVAS_PAGES.elementSelected,
    ),
  );
  const second = action(secondary);
  const box = toolbar(bar, {
    writer: "Welcome",
    actions: [first.node, second.node],
    section: CANVAS_PAGES.elementPath,
    row: CANVAS_PAGES.elementPathActions,
    paragraph: CANVAS_PAGES.layersSlot,
  });
  const heading = layerElement("h1", [], CANVAS_PAGES.elementOutside);
  const nav = layerElement("nav");
  const main = layerElement("main.example-screen", [
    nav,
    layerElement("header.example-head", [
      heading,
      layerElement("div.firna-view", [layerElement("div.firna-text")]),
    ]),
    layerElement("div.firna-view", [
      layerElement("div.firna-view", [layerElement("input.firna-textinput")]),
    ]),
    layerElement("aside.mokly_285825fff391_note", [
      layerElement("span.example-workspace-note-mark"),
      layerElement("div.mokly_285825fff391_copy", [
        layerElement("strong.inline-flex"),
        layerElement("span"),
      ]),
    ]),
    own.node,
    layerElement("a"),
    box.node,
    layerElement("p", [layerElement("a")]),
    layerElement("p", [layerElement("a")]),
  ]);
  return {
    nodes: rendered(main),
    details: own.node,
    toolbar: box.node,
    primary: first.node,
    secondary: second.node,
    toolbarSection: box.section,
    toolbarActions: box.row,
    primaryLink: first.link,
    detailsLink: own.link,
    nav,
    heading,
    slot: box.slot,
    slotParagraph: box.paragraph,
  };
}

/** Welcome's Layers tree, the same on each of its frames. */
export const WELCOME_LAYERS = welcomeLayers();

/** Details' tree, and the rows of the instances that its states select. */
function detailsLayers() {
  const { primary, secondary, toolbar: bar, welcome } = DETAILS_INSTANCES;
  const own = action(welcome);
  const first = action(primary);
  const second = action(secondary);
  const box = toolbar(bar, {
    writer: "Details",
    actions: [first.node, second.node],
  });
  const main = layerElement("main.example-screen", [
    layerElement("header.example-head", [
      layerElement("h1"),
      layerElement("div.firna-view", [layerElement("div.firna-text")]),
    ]),
    layerElement("p"),
    own.node,
    layerElement("a"),
    box.node,
  ]);
  return {
    nodes: rendered(main),
    welcome: own.node,
    toolbar: box.node,
    primary: first.node,
    secondary: second.node,
  };
}

/** Details' Layers tree, the same on each of its frames. */
export const DETAILS_LAYERS = detailsLayers();

/** Invoice's tree: its `main`, and the pay button that a state selects. */
function invoiceLayers() {
  const line = () =>
    layerElement("div", [layerElement("dt"), layerElement("dd")]);
  const pay = layerElement(
    "button.invoice-pay",
    [],
    CANVAS_PAGES.elementOutsideInvoice,
  );
  const main = layerElement("main.invoice", [
    layerElement("nav"),
    layerElement("h1"),
    layerElement("p"),
    layerElement("dl", [line(), line(), line()]),
    pay,
  ]);
  return { nodes: [main], pay };
}

/** Invoice's Layers tree on each of its Light frames. */
export const INVOICE_LAYERS = invoiceLayers();
