/**
 * What Inspect's Selection section says of a selected element: its holding
 * component or the entry, its tag, `id`, and classes, and its source, under
 * the "Selection" rules of the inspector design.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { ElementMapV1, ElementRow } from "@mokly/model";

import { selectedElementDetails } from "../src/shell/selected_element.js";

import {
  elementMap,
  inst,
  instance,
  ranges,
  readyUsage,
  slot,
  slotOf,
} from "./layers_fixture.js";
import { TITLES } from "./layers_pages_fixture.js";

const SCREEN = "src/screens/welcome.mokly.tsx";
const TEMPLATE = "src/components/toolbar/toolbar.html";

// Welcome uses a Toolbar and a Note, and passes an Action and a paragraph
// into the Toolbar's slot.
const pageRanges = ranges(
  [inst("toolbar")],
  [slotOf("toolbar-children"), 0],
  [inst("action"), 1],
  [inst("note")],
);

/**
 * The page's map: the Toolbar's template writes its `div` with its own
 * line, and a React render writes the rest without one.
 */
function pageMap(): ElementMapV1 {
  const map = elementMap(pageRanges, [
    ["main.page", null, null],
    ["div.toolbar", 0, 0],
    ["p", 1, 1],
    ["button.action", 1, 2],
    ["span.note", 0, 3],
  ]);
  const strings = [...map.strings, "bar", "toolbar  actions\tmain", TEMPLATE];
  const at = (value: string) => strings.indexOf(value);
  const rows: ElementRow[] = [...map.rows];
  const [tag, namespace, parent, region, , , , text] = rows[1]!;
  rows[1] = [
    tag,
    namespace,
    parent,
    region,
    at("bar"),
    at("toolbar  actions\tmain"),
    [at(TEMPLATE), 3, 5],
    text,
  ];
  return { ...map, strings, rows };
}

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

const WELCOME: { title: string; source: string | undefined } = {
  title: "Welcome",
  source: SCREEN,
};

const details = (element: number, entry = WELCOME) =>
  selectedElementDetails({
    element,
    entry,
    map: pageMap(),
    titles: TITLES,
    usage,
  });

test("an element with its own line names its holding component, its tag, id and classes, and that line", () => {
  assert.deepEqual(details(1), {
    owner: {
      kind: "component",
      key: "toolbar",
      copy: "r-0",
      title: "Toolbar",
      instanceId: "top",
    },
    tag: "div",
    id: "bar",
    classes: ["toolbar", "actions", "main"],
    source: { kind: "element", path: TEMPLATE, line: 3 },
  });
});

test("an element without its own line shows the line where its holding component is used, also for slot content", () => {
  assert.deepEqual(details(3), {
    owner: {
      kind: "component",
      key: "action",
      copy: "r-2",
      title: "Action",
      instanceId: "save",
    },
    tag: "button",
    id: undefined,
    classes: ["action"],
    source: { kind: "use", component: "Action", path: SCREEN, line: 27 },
  });
  // Welcome writes the paragraph into the Toolbar's slot, so the Toolbar
  // holds it, and its source is the line where Welcome uses the Toolbar.
  assert.deepEqual(details(2), {
    owner: {
      kind: "component",
      key: "toolbar",
      copy: "r-0",
      title: "Toolbar",
      instanceId: "top",
    },
    tag: "p",
    id: undefined,
    classes: [],
    source: { kind: "use", component: "Toolbar", path: SCREEN, line: 12 },
  });
});

test("an element of the entry without its own line shows the entry's file without a line", () => {
  assert.deepEqual(details(0), {
    owner: { kind: "entry", title: "Welcome" },
    tag: "main",
    id: undefined,
    classes: ["page"],
    source: { kind: "entry", path: SCREEN },
  });
  // An entry whose file the catalogue does not name gives no source.
  assert.equal(
    details(0, { title: "Welcome", source: undefined })?.source,
    undefined,
  );
});

test("an element whose holding component records no use has no source, and a missing row has no details", () => {
  assert.equal(details(4)?.source, undefined);
  assert.deepEqual(details(4)?.owner, {
    kind: "component",
    key: "note",
    copy: "r-3",
    title: "Note",
    instanceId: "tip",
  });
  assert.equal(details(5), undefined);
});
