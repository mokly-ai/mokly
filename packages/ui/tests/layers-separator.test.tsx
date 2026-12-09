import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen } from "@testing-library/react";

import {
  InspectSplit,
  LayersTree,
  type LayersSeparator,
} from "../src/layers-tree/layers-tree.js";

import { READY, ROWS } from "./layers-tree-fixture.js";

/**
 * A split 800px high whose tree draws `tree` pixels with a 60px head, and
 * whose separator records each report into `calls`.
 */
function renderSplit(
  calls: unknown[][],
  { share, tree = 320 }: { share?: number; tree?: number } = {},
  separator: LayersSeparator = {},
) {
  const { container } = render(
    <InspectSplit
      layers={
        <LayersTree
          frame="Mobile · Light"
          head={READY}
          rows={ROWS}
          separator={{
            onResizing: (resizing) => calls.push(["resizing", resizing]),
            onShare: (next) => calls.push(["share", next]),
            onShareCommit: (next) => calls.push(["commit", next]),
            share,
            ...separator,
          }}
        />
      }
    >
      <p>Selection</p>
    </InspectSplit>,
  );
  const split = container.querySelector(".mbk-inspect-split")!;
  const layers = container.querySelector(".mbk-layers")!;
  const head = container.querySelector(".mbk-layers-head")!;
  Object.defineProperty(split, "clientHeight", { value: 800 });
  Object.defineProperty(layers, "offsetHeight", { value: tree });
  Object.defineProperty(head, "offsetHeight", { value: 60 });
  return { container, layers };
}

function separator(): HTMLElement {
  return screen.getByRole("separator", { name: "Resize Layers" });
}

const PRIMARY = { button: 0, isPrimary: true, pointerId: 7 };

test("the split holds the tree and then the details, and the tree carries its share", () => {
  const { container, layers } = renderSplit([], { share: 0.25 });
  const split = container.querySelector(".mbk-inspect-split")!;
  assert.deepEqual(
    [...split.children].map((child) => child.className),
    ["mbk-layers mbk-reset", "mbk-inspect-details mbk-reset"],
  );
  assert.equal(layers.getAttribute("style"), "--mbk-layers-share: 0.25;");
  assert.deepEqual(
    [
      "aria-orientation",
      "aria-valuemax",
      "aria-valuemin",
      "aria-valuenow",
      "aria-valuetext",
      "tabindex",
    ].map((name) => separator().getAttribute(name)),
    ["horizontal", "100", "0", "25", "25 percent", "0"],
  );
});

test("Up and Down move the separator by 16px from the drawn tree, and Home and End choose its bounds", () => {
  const calls: unknown[][] = [];
  renderSplit(calls);
  for (const key of ["ArrowUp", "ArrowDown", "Home", "End"])
    assert.equal(fireEvent.keyDown(separator(), { key }), false, key);
  assert.equal(fireEvent.keyDown(separator(), { key: "Tab" }), true);
  // The head and three rows with the region's end: 60 + 72 + 9; the
  // Selection head: 800 - 32.
  assert.deepEqual(calls, [
    ["share", 304 / 800],
    ["commit", 304 / 800],
    ["share", 336 / 800],
    ["commit", 336 / 800],
    ["share", 141 / 800],
    ["commit", 141 / 800],
    ["share", 768 / 800],
    ["commit", 768 / 800],
  ]);
});

test("a tree shorter than its share moves up from its drawn height and down only past its share", () => {
  const calls: unknown[][] = [];
  renderSplit(calls, { tree: 200 });
  fireEvent.keyDown(separator(), { key: "ArrowDown" });
  fireEvent.keyDown(separator(), { key: "ArrowUp" });
  assert.deepEqual(calls, [
    ["share", 0.4],
    ["commit", 0.4],
    ["share", 184 / 800],
    ["commit", 184 / 800],
  ]);
});

test("a key keeps the separator inside its bounds", () => {
  const calls: unknown[][] = [];
  renderSplit(calls, { tree: 150 });
  fireEvent.keyDown(separator(), { key: "ArrowUp" });
  const { container } = renderSplit(calls, { share: 0.95, tree: 760 });
  fireEvent.keyDown(container.querySelector('[role="separator"]')!, {
    key: "ArrowDown",
  });
  assert.deepEqual(calls, [
    ["share", 141 / 800],
    ["commit", 141 / 800],
    ["share", 768 / 800],
    ["commit", 768 / 800],
  ]);
});

test("a double click restores two fifths, or asks a host that forgets the share to reset it", () => {
  const calls: unknown[][] = [];
  const { container } = renderSplit(calls, { share: 0.7 });
  fireEvent.doubleClick(separator());
  container.remove();
  renderSplit(calls, {}, { onShareReset: () => calls.push(["reset"]) });
  fireEvent.doubleClick(screen.getAllByRole("separator").at(-1)!);
  assert.deepEqual(calls, [["share", 0.4], ["commit", 0.4], ["reset"]]);
});

test("a primary drag captures the pointer, reports each bounded share, and keeps the last one", () => {
  const calls: unknown[][] = [];
  renderSplit(calls);
  const capture: unknown[][] = [];
  const captured = new Set<number>();
  Object.assign(separator(), {
    hasPointerCapture: (pointer: number) => captured.has(pointer),
    releasePointerCapture: (pointer: number) => {
      capture.push(["release", pointer]);
      captured.delete(pointer);
    },
    setPointerCapture: (pointer: number) => {
      capture.push(["set", pointer]);
      captured.add(pointer);
    },
  });
  fireEvent.pointerDown(separator(), { ...PRIMARY, button: 2 });
  assert.equal(
    fireEvent.pointerDown(separator(), { ...PRIMARY, clientY: 400 }),
    false,
  );
  assert.equal(separator().hasAttribute("data-layers-dragging"), true);
  fireEvent.pointerMove(separator(), { ...PRIMARY, clientY: 440 });
  fireEvent.pointerMove(separator(), { ...PRIMARY, clientY: 300 });
  fireEvent.pointerMove(separator(), { ...PRIMARY, clientY: 0 });
  fireEvent.pointerUp(separator(), PRIMARY);
  fireEvent.pointerUp(separator(), PRIMARY);
  assert.equal(separator().hasAttribute("data-layers-dragging"), false);
  assert.deepEqual(calls, [
    ["resizing", true],
    ["share", 360 / 800],
    ["share", 220 / 800],
    ["share", 141 / 800],
    ["resizing", false],
    ["commit", 141 / 800],
  ]);
  assert.deepEqual(capture, [
    ["set", 7],
    ["release", 7],
  ]);
});

test("a separator without a share callback, or in a static depiction, is a picture of its grip", () => {
  const { container } = render(
    <>
      <LayersTree
        frame="Mobile · Light"
        head={READY}
        rows={ROWS}
        separator={{ share: 0.5 }}
      />
      <LayersTree
        frame="Mobile · Light"
        head={READY}
        interactive={false}
        rows={ROWS}
        separator={{ onShare: () => undefined }}
      />
    </>,
  );
  assert.equal(screen.queryAllByRole("separator").length, 0);
  assert.deepEqual(
    [...container.querySelectorAll("[data-layers-separator]")].map((grip) =>
      grip.getAttribute("aria-hidden"),
    ),
    ["true", "true"],
  );
});
