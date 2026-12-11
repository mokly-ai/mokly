import assert from "node:assert/strict";
import { test } from "node:test";

import {
  escapeStep,
  type EscapeEvidence,
} from "../src/shell/canvas_escape_step.js";
import type { CanvasSelected } from "../src/shell/canvas_selection.js";

import {
  elementLayers,
  inst,
  instance,
  pageLayers,
  ranges,
  readyUsage,
  root,
  slot,
  slotOf,
  type PageElement,
  type ReadyUsage,
} from "./layers_fixture.js";

const frame = "desktop-light";

const instanceOf = (key: string, copy?: string): CanvasSelected => ({
  kind: "instance",
  frame,
  key,
  copy,
});
const elementOf = (element: number): CanvasSelected => ({
  kind: "element",
  frame,
  element,
});

/** A page's evidence: its usage, and the layers of its elements. */
const evidence = (
  usage: ReadyUsage,
  elements: readonly PageElement[],
): EscapeEvidence => ({
  usage,
  layers: pageLayers(usage, elementLayers(usage.ranges, elements)),
});

// Welcome renders a Card and a Banner. The Card renders a Toolbar and passes
// an Action into the Toolbar's slot, and the Action renders an Icon. The
// elements have the session ids 1 to 8 in tree order.
const welcomeRanges = ranges(
  [inst("card")],
  [inst("toolbar"), 0],
  [slotOf("toolbar-children"), 1],
  [inst("action"), 2],
  [inst("icon"), 3],
  [inst("banner")],
);
const welcome = evidence(
  readyUsage({
    instances: [
      instance("card", "components/card", "main"),
      instance("toolbar", "components/toolbar", "top", "card"),
      instance(
        "action",
        "components/action",
        "save",
        "card",
        "toolbar-children",
      ),
      instance("icon", "components/icon", "glyph", "action"),
      instance("banner", "components/banner", "notice"),
    ],
    slots: [slot("toolbar-children", "toolbar", "children", "card")],
    ranges: welcomeRanges,
  }),
  [
    ["main", null, null],
    ["section.card", 0, 0],
    ["div.toolbar", 1, 1],
    ["span.label", 2, 1],
    ["p", 3, 2],
    ["button.action", 4, 3],
    ["svg.icon", 5, 4],
    ["aside.banner", null, 5],
  ],
);

test("Escape from a nested component selects its holding component with that component's copy, and from an outermost component it clears", () => {
  assert.deepEqual(
    escapeStep(instanceOf("icon", "r-4"), welcome),
    instanceOf("action", "r-3"),
  );
  assert.deepEqual(
    escapeStep(instanceOf("toolbar", "r-1"), welcome),
    instanceOf("card", "r-0"),
  );
  assert.equal(escapeStep(instanceOf("card", "r-0"), welcome), undefined);
  assert.equal(escapeStep(instanceOf("banner", "r-5"), welcome), undefined);
});

test("Escape from an instance in another component's slot selects the receiving component, not the component that wrote it", () => {
  assert.deepEqual(
    escapeStep(instanceOf("action", "r-3"), welcome),
    instanceOf("toolbar", "r-1"),
  );
});

test("Escape from an element selects its parent element, or the holding component of a top element, and clears on an entry's child of body", () => {
  assert.deepEqual(escapeStep(elementOf(4), welcome), elementOf(3));
  // Slot content whose parent the Toolbar holds too steps to that parent.
  assert.deepEqual(escapeStep(elementOf(5), welcome), elementOf(4));
  // The Toolbar's top element, whose parent is the Card's.
  assert.deepEqual(
    escapeStep(elementOf(3), welcome),
    instanceOf("toolbar", "r-1"),
  );
  // A child of body inside a component is a top element too.
  assert.deepEqual(
    escapeStep(elementOf(8), welcome),
    instanceOf("banner", "r-5"),
  );
  assert.equal(escapeStep(elementOf(1), welcome), undefined);
});

// A Card renders its slot twice, in a Panel and in a Frame, so its Badge
// has a copy in each.
const galleryRanges = ranges(
  [inst("card")],
  [inst("panel"), 0],
  [slotOf("panel-children"), 1],
  [inst("badge"), 2],
  [inst("frame"), 0],
  [slotOf("frame-children"), 4],
  [inst("badge"), 5],
);
const gallery = evidence(
  readyUsage({
    instances: [
      instance("badge", "components/badge", "new", undefined, "card-children"),
      instance("card", "components/card", "main"),
      instance("frame", "components/frame", "inner", "card"),
      instance("panel", "components/panel", "outer", "card"),
    ],
    ranges: galleryRanges,
  }),
  [
    ["article.card", null, 0],
    ["div.panel", 0, 1],
    ["b.badge", 1, 3],
    ["div.frame", 0, 4],
    ["b.badge", 3, 6],
  ],
);

test("Escape steps up from the chosen copy, and from an element to the copy that holds it", () => {
  assert.deepEqual(
    escapeStep(instanceOf("badge", "r-6"), gallery),
    instanceOf("frame", "r-4"),
  );
  assert.deepEqual(
    escapeStep(instanceOf("badge", "r-3"), gallery),
    instanceOf("panel", "r-1"),
  );
  assert.deepEqual(
    escapeStep(elementOf(5), gallery),
    instanceOf("badge", "r-6"),
  );
  // A copy that names no range of the key steps up from the first copy.
  assert.deepEqual(
    escapeStep(instanceOf("badge", "r-4"), gallery),
    instanceOf("panel", "r-1"),
  );
});

// A component's own page: the renderer's wrapper holds the root range, which
// holds the Toolbar's markup and an Icon.
const pageRanges = ranges([root()], [inst("icon"), 0]);
const componentPage = evidence(
  readyUsage({
    instances: [instance("icon", "components/icon", "glyph")],
    ranges: pageRanges,
  }),
  [
    ["div.wrapper", null, null],
    ["div.toolbar", 0, 0],
    ["svg.icon", 1, 1],
  ],
);

test("the root range of a component's own page is no holding component", () => {
  assert.equal(escapeStep(instanceOf("icon", "r-1"), componentPage), undefined);
  assert.deepEqual(escapeStep(elementOf(2), componentPage), elementOf(1));
  assert.deepEqual(
    escapeStep(elementOf(3), componentPage),
    instanceOf("icon", "r-1"),
  );
  assert.equal(escapeStep(elementOf(1), componentPage), undefined);
});

test("Escape from a frame clears, and so does a step whose usage or layers are missing", () => {
  assert.equal(escapeStep({ kind: "frame", frame }, welcome), undefined);
  const noUsage = { usage: undefined, layers: welcome.layers };
  assert.equal(escapeStep(instanceOf("icon", "r-4"), noUsage), undefined);
  assert.equal(escapeStep(elementOf(4), noUsage), undefined);
  const noLayers = { usage: welcome.usage, layers: undefined };
  assert.equal(escapeStep(elementOf(4), noLayers), undefined);
  // The instance step needs no layers.
  assert.deepEqual(
    escapeStep(instanceOf("icon", "r-4"), noLayers),
    instanceOf("action", "r-3"),
  );
});
