/**
 * What Inspect's Selection section says of a selected element: its holding
 * component or the entry, its tag, `id`, and classes, and its source, under
 * the "Selection" rules of the inspector design.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { selectedElementDetails } from "../src/shell/selected_element.js";

import {
  elementLayers,
  inst,
  instance,
  pageLayers,
  ranges,
  readyUsage,
  slot,
  slotOf,
} from "./layers_fixture.js";
import { TITLES } from "./layers_pages_fixture.js";

const SCREEN = "src/screens/welcome.mokly.tsx";

// Welcome uses a Toolbar and a Note, and passes an Action and a paragraph
// into the Toolbar's slot.
const pageRanges = ranges(
  [inst("toolbar")],
  [slotOf("toolbar-children"), 0],
  [inst("action"), 1],
  [inst("note")],
);

const usage = readyUsage({
  instances: [
    {
      ...instance("toolbar", "components/toolbar", "top"),
      source: { path: SCREEN, line: 12, column: 7 },
    },
    {
      ...instance(
        "action",
        "components/action",
        "save",
        undefined,
        "toolbar-children",
      ),
      source: { path: SCREEN, line: 27, column: 9 },
    },
    // The Note's use records no source.
    instance("note", "components/note", "tip"),
  ],
  slots: [slot("toolbar-children", "toolbar", "children")],
  ranges: pageRanges,
});

/**
 * The page's layers, with the session ids 1 to 5 in tree order. The
 * Toolbar's `div` has an `id`, and a `class` with runs of whitespace.
 */
const list = elementLayers(pageRanges, [
  ["main.page", null, null],
  ["div.toolbar", 0, 0],
  ["p", 1, 1],
  ["button.action", 1, 2],
  ["span.note", 0, 3],
]);
const layers = pageLayers(usage, {
  ...list,
  layers: list.layers.map((layer) =>
    layer.element === 2
      ? { ...layer, id: "bar", className: "toolbar  actions\tmain" }
      : layer,
  ),
});

const WELCOME: { title: string; source: string | undefined } = {
  title: "Welcome",
  source: SCREEN,
};

const details = (element: number, entry = WELCOME) =>
  selectedElementDetails({
    element,
    entry,
    layers,
    titles: TITLES,
    usage,
  });

test("an element names its holding component, its tag, its id, and its classes, and the line where that component is used", () => {
  assert.deepEqual(details(2), {
    owner: {
      kind: "component",
      key: "toolbar",
      copy: "r-0",
      title: "Toolbar",
      instanceId: "top",
    },
    tag: "div",
    idAttribute: "bar",
    classes: ["toolbar", "actions", "main"],
    source: { kind: "use", path: SCREEN, line: 12 },
  });
});

test("an element shows the line where its holding component is used, also for slot content", () => {
  assert.deepEqual(details(4), {
    owner: {
      kind: "component",
      key: "action",
      copy: "r-2",
      title: "Action",
      instanceId: "save",
    },
    tag: "button",
    classes: ["action"],
    source: { kind: "use", path: SCREEN, line: 27 },
  });
  // Welcome writes the paragraph into the Toolbar's slot, so the Toolbar
  // holds it, and its source is the line where Welcome uses the Toolbar.
  assert.deepEqual(details(3), {
    owner: {
      kind: "component",
      key: "toolbar",
      copy: "r-0",
      title: "Toolbar",
      instanceId: "top",
    },
    tag: "p",
    classes: [],
    source: { kind: "use", path: SCREEN, line: 12 },
  });
});

test("an element of the entry shows the entry's file without a line", () => {
  assert.deepEqual(details(1), {
    owner: { kind: "entry", title: "Welcome" },
    tag: "main",
    classes: ["page"],
    source: { kind: "entry", path: SCREEN },
  });
  // An entry whose file the catalogue does not name gives no source.
  assert.equal(
    details(1, { title: "Welcome", source: undefined })?.source,
    undefined,
  );
});

test("an element whose holding component records no use has no source, and an element that the layers lack has no details", () => {
  assert.equal(details(5)?.source, undefined);
  assert.deepEqual(details(5)?.owner, {
    kind: "component",
    key: "note",
    copy: "r-3",
    title: "Note",
    instanceId: "tip",
  });
  assert.equal(details(6), undefined);
});
