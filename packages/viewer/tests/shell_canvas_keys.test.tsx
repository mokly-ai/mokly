import assert from "node:assert/strict";
import { test } from "node:test";

import { getByRole } from "@testing-library/react";

import { assertSameElement } from "../../../tests/helpers/dom_assertions.js";
import type { CanvasSelected } from "../src/shell/canvas_selection.js";
import { layersModel } from "../src/shell/layers_model.js";
import type { LayersLayer } from "../src/shell/layers_rows.js";
import { CatalogueNav } from "../src/shell/nav.js";
import { ShellMain } from "../src/shell/views.js";
import { WorkspaceLayers } from "../src/shell/workspace_layers.js";

import { canvasPlans } from "./canvas_frame_fixture.js";
import { layersInput } from "./layers_input_fixture.js";
import { listed, TITLES, WELCOME } from "./layers_pages_fixture.js";
import { commandView, press } from "./shell_command_fixture.js";
import { keyTarget } from "./shell_key_fixture.js";
import { catalogue, context } from "./shell_state_fixture.js";

test("the pane keys act in a text field, skip missing panes, and do not repeat", (t) => {
  const show = commandView(t);
  assert.equal(press("F6"), false);
  assert.equal(press("F6", { shiftKey: true }), false);
  show(
    <>
      <CatalogueNav context={context} />
      <ShellMain
        catalogue={catalogue}
        context={context}
        view={{ kind: "home" }}
      />
    </>,
  );
  const nav = getByRole(document.body, "button", { name: "Collapse all" });
  const main = getByRole(document.body, "main");
  // The unit-test document has no layout. These two panes have visible boxes.
  for (const pane of [nav, main])
    t.mock.method(pane, "getClientRects", () => [new DOMRect()]);
  const search = keyTarget('<input type="search">');
  assert.ok(search instanceof HTMLInputElement);
  search.focus();
  assert.equal(press("F6", { repeat: true }, search), false);
  assertSameElement(document.activeElement, search);
  assert.equal(press("F6", {}, search), true);
  assertSameElement(document.activeElement, nav);
  search.focus();
  assert.equal(press("F6", { shiftKey: true }, search), true);
  assertSameElement(document.activeElement, main);
  assert.equal(press("F6", {}, main), true);
  assertSameElement(document.activeElement, nav);
});

test("Enter selects the first Layers child in Inspect and leaves native controls alone", (t) => {
  const show = commandView(t);
  const [frame] = canvasPlans("product/browse/home");
  assert.ok(frame);
  const model = layersModel({
    elements: listed(WELCOME),
    entryTitle: "Welcome",
    titles: TITLES,
    usage: WELCOME.usage,
  });
  const selectedLayers: LayersLayer[] = [];
  const select = (selected: CanvasSelected | undefined, shown = true) =>
    show(
      <WorkspaceLayers
        input={layersInput(frame, {
          selected,
          select: (_frame, layer) => layer && selectedLayers.push(layer),
          titles: TITLES,
        })}
        layers={{ holds: () => true, model: () => model }}
        shown={shown}
      />,
    );
  select(undefined);
  assert.equal(press("Enter"), false);
  const wholeFrame = { kind: "frame", frame: frame.key } as const;
  select(wholeFrame, false);
  assert.equal(press("Enter"), false);
  select(wholeFrame);
  for (const markup of [
    "<button>Fit</button>",
    '<a href="/view">Entry</a>',
    '<div role="tab" tabindex="0">Browse</div>',
    '<input type="checkbox" role="switch">',
    '<div role="treeitem" tabindex="0">Toolbar</div>',
    "<textarea></textarea>",
  ]) {
    assert.equal(press("Enter", {}, keyTarget(markup)), false, markup);
  }
  assert.equal(press("Enter", { repeat: true }), false);
  assert.equal(press("Enter"), true);
  select({ kind: "element", frame: frame.key, element: 1 });
  assert.equal(press("Enter"), true);
  select({ kind: "instance", frame: frame.key, key: "toolbar", copy: "r-0" });
  assert.equal(press("Enter"), true);
  select({ kind: "element", frame: frame.key, element: 6 });
  assert.equal(press("Enter"), false, "a leaf has no child");
  assert.deepEqual(selectedLayers, [
    { kind: "element", element: 1, name: "main.page" },
    { kind: "element", element: 2, name: "header" },
    { kind: "element", element: 3, name: "div.toolbar" },
  ]);
});
