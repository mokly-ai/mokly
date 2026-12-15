import { COMPONENT_IDENTITIES } from "./component_identity.js";
import { TOOLBAR_INSTANCES } from "./instance_records.js";
import {
  layerComponent,
  layerElement as el,
  type LayerNode,
} from "./layers.js";

/*
 * The Layers trees of component frames, from the element layers and the
 * usage records of the example's static build. A component's own page has no
 * row for the component itself: its root region holds its top elements, and
 * each nested instance has its row.
 */

/** The renderer's two wrappers around a component page's top element. */
function rendered(top: LayerNode): LayerNode[] {
  return [el("div", [el("div", [top])])];
}

const { action: ACTION, toolbar: TOOLBAR } = COMPONENT_IDENTITIES;

/** One of the Toolbar's Actions: its wrapper, its link, and the link's text. */
function action(instance: (typeof TOOLBAR_INSTANCES)["primary"]) {
  return layerComponent(instance, [
    el(ACTION.root, [el("a.firna-view", [el("div.firna-text")])]),
  ]);
}

/** The Toolbar's own example, which renders its two Actions. */
function toolbarLayers() {
  const primary = action(TOOLBAR_INSTANCES.primary);
  const secondary = action(TOOLBAR_INSTANCES.secondary);
  const section = el(TOOLBAR.root, [
    el("h2"),
    el("div"),
    el("div.example-toolbar-actions", [primary, secondary]),
  ]);
  return { nodes: rendered(section), primary, secondary };
}

/** The Toolbar's Layers tree on the frames of its own example. */
export const TOOLBAR_LAYERS = toolbarLayers();

/** The Action's button, which a page of the Action renders without a link. */
function actionButton(): LayerNode {
  return el("button.firna-view", [el("div.firna-text")]);
}

/**
 * The Action's pages, which render no registered component: its own example,
 * Disabled, and Secondary hold the button alone, and Default adds its hint.
 */
export const ACTION_LAYERS = {
  own: rendered(el(ACTION.root, [actionButton()])),
  default: rendered(
    el(ACTION.root, [actionButton(), el("p.example-action-hint")]),
  ),
  disabled: rendered(el(ACTION.root, [actionButton()])),
} as const;

/** One version of the Welcome sketch in a pane of the Swipe frame. */
function paneSketch(withIntroduction: boolean, action?: LayerNode) {
  return el("div.mb-pane", [
    el("div.mb-pane-doc", [
      el("div.mbk-shot", [
        el("div.mbk-shot-pad", [
          el("div.mbk-shot-nav"),
          el("h2"),
          ...(withIntroduction ? [el("p")] : []),
          el("span.mbk-shot-action"),
          el("div.mbk-shot-link-row", [el("span.mbk-shot-link")]),
          el("div.mbk-shot-toolbar", [
            el("strong"),
            el("span"),
            el("div.mbk-shot-toolbar-actions", [
              action ?? el("span.mbk-shot-action"),
              el("span.mbk-shot-action"),
            ]),
          ]),
        ]),
      ]),
    ]),
  ]);
}

/** A glyph of the Canvas parts: its svg and its strokes. */
function glyph(...strokes: string[]): LayerNode {
  return el(
    "svg.cv-glyph",
    strokes.map((stroke) => el(stroke)),
  );
}

/**
 * A design mockup whose rows nest 16 levels deep: the Swipe sample of the
 * Canvas frame, with the deepest element selected, an Action of the current
 * version's Toolbar sketch.
 */
function deepLayers() {
  const selected = el("span.mbk-shot-action");
  const divider = layerComponent(
    { component: "Swipe divider", id: "swipe-divider" },
    [
      el("div.cv-swipe", [
        el("span.cv-swipe-line"),
        el("span.cv-swipe-tag"),
        el("span.cv-swipe-tag"),
        el("span.cv-swipe-grip", [glyph("path")]),
      ]),
    ],
  );
  const frame = el("figure.cv-frame", [
    el("figcaption.cv-frame-label", [
      glyph("rect", "path"),
      el("span.cv-frame-name"),
      el("span.cv-frame-size"),
    ]),
    el("div.cv-frame-clip", [
      el("div.cv-frame-scale", [
        el("div.cv-frame-swipe", [
          el("div.mb-viewport", [
            el("div.mb-viewport-box", [
              paneSketch(false),
              paneSketch(true, selected),
            ]),
            el("div.mb-viewport-spacer"),
          ]),
        ]),
      ]),
    ]),
    divider,
  ]);
  return {
    nodes: [
      el("div", [
        el("div", [el("div.cv", [el("div.mbk-library-host", [frame])])]),
      ]),
    ],
    selected,
  };
}

/** The Layers tree of a deep design mockup, with its deepest row selected. */
export const DEEP_LAYERS = deepLayers();
