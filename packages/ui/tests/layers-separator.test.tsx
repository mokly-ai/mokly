import "./dom.js";

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { act, fireEvent, render, screen } from "@testing-library/react";

import {
  InspectSplit,
  LayersTree,
  type LayersSeparator,
} from "../src/layers-tree/layers-tree.js";

import { READY, ROWS } from "./layers-tree-fixture.js";

/**
 * The resize observers that the separators hold, which a test reports a
 * size change to, as the browser does after a layout.
 */
const observers = new Map<ResizeObserverCallback, Set<Element>>();
const previous = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");
Object.defineProperty(globalThis, "ResizeObserver", {
  configurable: true,
  writable: true,
  value: class Observer {
    #callback: ResizeObserverCallback;
    constructor(callback: ResizeObserverCallback) {
      this.#callback = callback;
      observers.set(callback, new Set());
    }
    observe(target: Element) {
      observers.get(this.#callback)?.add(target);
    }
    unobserve() {}
    disconnect() {
      observers.delete(this.#callback);
    }
  },
});
after(() => {
  if (previous) Object.defineProperty(globalThis, "ResizeObserver", previous);
  else Reflect.deleteProperty(globalThis, "ResizeObserver");
});

/** Report a size change of the element to each observer of it. */
function resize(element: Element) {
  act(() => {
    for (const [callback, targets] of observers)
      if (targets.has(element)) callback([], {} as unknown as ResizeObserver);
  });
}

/** Give an element a size that happy-dom does not compute. */
function size(element: Element, name: string, value: number) {
  Object.defineProperty(element, name, { configurable: true, value });
}

/**
 * A split 800px high whose tree draws `tree` pixels with a 60px head, and
 * whose separator records each report into `calls`.
 */
function renderSplit(
  calls: unknown[][],
  { share, tree = 400 }: { share?: number; tree?: number } = {},
  separator: LayersSeparator = {},
) {
  const { container } = render(
    <InspectSplit
      layers={
        <LayersTree
          count="1 frame"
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
  size(split, "clientHeight", 800);
  size(layers, "offsetHeight", tree);
  size(head, "offsetHeight", 60);
  resize(split);
  return { container, head, layers, split };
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
    // The bounds, 141 and 764 of 800px, round inward.
    ["horizontal", "95", "18", "25", "25 percent", "0"],
  );
});

test("without a host share, the tree writes the starting share, and the separator announces the drawn tree's", () => {
  const { layers } = renderSplit([], { tree: 240 });
  assert.equal(layers.getAttribute("style"), "--mbk-layers-share: 0.5;");
  assert.equal(separator().getAttribute("aria-valuenow"), "30");
});

test("a split or a head that changes its height measures the range again, which the value, Home, and End follow", () => {
  const calls: unknown[][] = [];
  const { head, split } = renderSplit(calls, { share: 0.95, tree: 760 });
  const range = () =>
    ["aria-valuemin", "aria-valuemax", "aria-valuenow"].map((name) =>
      separator().getAttribute(name),
    );
  assert.deepEqual(range(), ["18", "95", "95"]);
  // 141 and 314 of 350px, 40.3 and 89.7 percent, round inward, and the
  // kept share is clamped into the range.
  size(split, "clientHeight", 350);
  resize(split);
  assert.deepEqual(range(), ["41", "89", "89"]);
  // A head of 120px: 120 + 72 + 9 of 350px, 57.4 percent.
  size(head, "offsetHeight", 120);
  resize(head);
  assert.deepEqual(range(), ["58", "89", "89"]);
  // Home and End stop at the bounds of the range that the separator
  // announces, also before a later size change is reported.
  size(split, "clientHeight", 600);
  fireEvent.keyDown(separator(), { key: "Home" });
  fireEvent.keyDown(separator(), { key: "End" });
  assert.deepEqual(calls, [
    ["share", 201 / 350],
    ["commit", 201 / 350],
    ["share", 314 / 350],
    ["commit", 314 / 350],
  ]);
});

test("Up and Down move the separator by 16px from the drawn tree, and Home and End choose its bounds", () => {
  const calls: unknown[][] = [];
  renderSplit(calls);
  for (const key of ["ArrowUp", "ArrowDown", "Home", "End"])
    assert.equal(fireEvent.keyDown(separator(), { key }), false, key);
  assert.equal(fireEvent.keyDown(separator(), { key: "Tab" }), true);
  // The head and three rows with the region's end: 60 + 72 + 9; the
  // Selection strip: 800 - 36.
  assert.deepEqual(calls, [
    ["share", 384 / 800],
    ["commit", 384 / 800],
    ["share", 416 / 800],
    ["commit", 416 / 800],
    ["share", 141 / 800],
    ["commit", 141 / 800],
    ["share", 764 / 800],
    ["commit", 764 / 800],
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
    ["share", 764 / 800],
    ["commit", 764 / 800],
  ]);
});

test("a tree shorter than three rows stays as it is under Up and Home, and Down lengthens it", () => {
  const calls: unknown[][] = [];
  renderSplit(calls, { tree: 88 });
  assert.equal(separator().getAttribute("aria-valuenow"), "11");
  fireEvent.keyDown(separator(), { key: "ArrowUp" });
  fireEvent.keyDown(separator(), { key: "Home" });
  assert.deepEqual(calls, []);
  fireEvent.keyDown(separator(), { key: "ArrowDown" });
  assert.deepEqual(calls, [
    ["share", 104 / 800],
    ["commit", 104 / 800],
  ]);
});

test("a press on the separator without a move chooses no share", () => {
  const calls: unknown[][] = [];
  renderSplit(calls);
  fireEvent.pointerDown(separator(), { ...PRIMARY, clientY: 400 });
  fireEvent.pointerUp(separator(), PRIMARY);
  assert.deepEqual(calls, [
    ["resizing", true],
    ["resizing", false],
  ]);
});

test("a double click restores one half, or asks a host that forgets the share to reset it", () => {
  const calls: unknown[][] = [];
  const { container } = renderSplit(calls, { share: 0.7 });
  fireEvent.doubleClick(separator());
  container.remove();
  renderSplit(calls, {}, { onShareReset: () => calls.push(["reset"]) });
  fireEvent.doubleClick(screen.getAllByRole("separator").at(-1)!);
  assert.deepEqual(calls, [["share", 0.5], ["commit", 0.5], ["reset"]]);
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
    ["share", 440 / 800],
    ["share", 300 / 800],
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
        count="1 frame"
        head={READY}
        rows={ROWS}
        separator={{ share: 0.5 }}
      />
      <LayersTree
        count="1 frame"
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
