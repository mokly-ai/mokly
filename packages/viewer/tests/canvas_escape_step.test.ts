import assert from "node:assert/strict";
import { test } from "node:test";

import type { MountedFrame } from "@mokly/frame";

import {
  escapeAction,
  escapeStep,
  type EscapeEvidence,
} from "../src/shell/canvas_escape_step.js";
import {
  NO_SELECTION,
  type CanvasSelected,
} from "../src/shell/canvas_selection.js";

import {
  addFrame,
  atMapUrl,
  elementRegistry,
} from "./frame_elements_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";
import {
  checkedPage,
  elementMap,
  inst,
  instance,
  ranges,
  readyUsage,
  root,
  slot,
  slotOf,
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

// Welcome renders a Card and a Banner. The Card renders a Toolbar and passes
// an Action into the Toolbar's slot, and the Action renders an Icon.
const welcomeRanges = ranges(
  [inst("card")],
  [inst("toolbar"), 0],
  [slotOf("toolbar-children"), 1],
  [inst("action"), 2],
  [inst("icon"), 3],
  [inst("banner")],
);
const welcome: EscapeEvidence = {
  usage: readyUsage({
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
  map: elementMap(welcomeRanges, [
    ["main", null, null],
    ["section.card", 0, 0],
    ["div.toolbar", 1, 1],
    ["span.label", 2, 1],
    ["p", 3, 2],
    ["button.action", 4, 3],
    ["svg.icon", 5, 4],
    ["aside.banner", null, 5],
  ]),
};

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
  assert.deepEqual(escapeStep(elementOf(3), welcome), elementOf(2));
  // Slot content whose parent the Toolbar holds too steps to that parent.
  assert.deepEqual(escapeStep(elementOf(4), welcome), elementOf(3));
  // The Toolbar's top element, whose parent is the Card's.
  assert.deepEqual(
    escapeStep(elementOf(2), welcome),
    instanceOf("toolbar", "r-1"),
  );
  // A child of body inside a component is a top element too.
  assert.deepEqual(
    escapeStep(elementOf(7), welcome),
    instanceOf("banner", "r-5"),
  );
  assert.equal(escapeStep(elementOf(0), welcome), undefined);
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
const gallery: EscapeEvidence = {
  usage: readyUsage({
    instances: [
      instance("badge", "components/badge", "new", undefined, "card-children"),
      instance("card", "components/card", "main"),
      instance("frame", "components/frame", "inner", "card"),
      instance("panel", "components/panel", "outer", "card"),
    ],
    ranges: galleryRanges,
  }),
  map: elementMap(galleryRanges, [
    ["article.card", null, 0],
    ["div.panel", 0, 1],
    ["b.badge", 1, 3],
    ["div.frame", 0, 4],
    ["b.badge", 3, 6],
  ]),
};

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
    escapeStep(elementOf(4), gallery),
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
const componentPage: EscapeEvidence = {
  usage: readyUsage({
    instances: [instance("icon", "components/icon", "glyph")],
    ranges: pageRanges,
  }),
  map: elementMap(pageRanges, [
    ["div.wrapper", null, null],
    ["div.toolbar", 0, 0],
    ["svg.icon", 1, 1],
  ]),
};

test("the root range of a component's own page is no holding component", () => {
  assert.equal(escapeStep(instanceOf("icon", "r-1"), componentPage), undefined);
  assert.deepEqual(escapeStep(elementOf(1), componentPage), elementOf(0));
  assert.deepEqual(
    escapeStep(elementOf(2), componentPage),
    instanceOf("icon", "r-1"),
  );
  assert.equal(escapeStep(elementOf(0), componentPage), undefined);
});

test("an Escape action steps up on the document that holds the selection with its checked map, and clears on a replaced document", async () => {
  const page = checkedPage();
  const { registry } = elementRegistry((url) => atMapUrl(url, page.map));
  const { session } = addFrame(registry, { usage: page.usage });
  const elements = await registry.elements.prepare(session);
  assert.equal(elements.kind, "ready");
  const [toolbar, action] = page.usage.instances.map(({ key }) => key) as [
    string,
    string,
  ];
  const state = (
    selected: CanvasSelected,
    generation = session.generation,
  ) => ({
    ...NO_SELECTION,
    generation,
    selected,
  });
  const step = (selected: CanvasSelected) => ({
    type: "select",
    generation: session.generation,
    selected,
    reveal: true,
  });
  assert.deepEqual(
    escapeAction(state(instanceOf(action, "r-2")), session, elements),
    step(instanceOf(toolbar, "r-0")),
  );
  assert.deepEqual(
    escapeAction(state(elementOf(3)), session, elements),
    step(instanceOf(action, "r-2")),
  );
  assert.deepEqual(
    escapeAction(state(elementOf(3)), session, { kind: "pending" }),
    { type: "clear" },
  );
  assert.deepEqual(
    escapeAction(
      state(instanceOf(action, "r-2"), session.generation - 1),
      session,
      elements,
    ),
    { type: "clear" },
  );
  // A selection without a generation steps up on the frame's document.
  const unset = { ...NO_SELECTION, selected: instanceOf(action, "r-2") };
  assert.equal(unset.generation, undefined);
  assert.deepEqual(
    escapeAction(unset, session, elements),
    step(instanceOf(toolbar, "r-0")),
  );
  // A page that still loads, and usage beyond the inspector's bounds, clear.
  const loading = addFrame(registry, {
    loading: deferred<MountedFrame>().promise,
    usage: page.usage,
  }).session;
  const extra = Array.from({ length: 4094 }, (_, index) => ({
    id: `r-${index + 3}`,
    target: { kind: "slot" as const, slotKey: "d".repeat(64) },
  }));
  const usage = { ...page.usage, ranges: [...page.usage.ranges, ...extra] };
  const beyond = addFrame(registry, { usage }).session;
  for (const other of [loading, beyond])
    assert.deepEqual(
      escapeAction(
        state(instanceOf(action, "r-2"), other.generation),
        other,
        undefined,
      ),
      { type: "clear" },
      other.status,
    );
});

test("Escape from a frame clears, and so does a step whose usage or map is missing", () => {
  assert.equal(escapeStep({ kind: "frame", frame }, welcome), undefined);
  const noUsage = { usage: undefined, map: welcome.map };
  assert.equal(escapeStep(instanceOf("icon", "r-4"), noUsage), undefined);
  assert.equal(escapeStep(elementOf(3), noUsage), undefined);
  const noMap = { usage: welcome.usage, map: undefined };
  assert.equal(escapeStep(elementOf(3), noMap), undefined);
  // The instance step needs no map.
  assert.deepEqual(
    escapeStep(instanceOf("icon", "r-4"), noMap),
    instanceOf("action", "r-3"),
  );
});
