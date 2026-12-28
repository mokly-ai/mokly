import "./dom.js";

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { fireEvent, screen } from "@testing-library/react";

import type { LayersTreeRow } from "../src/layers-tree/layers-tree.js";

import { renderTree } from "./layers-tree-fixture.js";

/** The rows region's size, which a test changes as a sheet opens. */
interface View {
  height: number;
  width: number;
}

/**
 * Give the tree a layout that happy-dom does not compute: each row 24px
 * high in list order, and a rows region of the view's size. Record each
 * resize observer, so a test reports a size change as the browser does.
 */
function layOut(t: TestContext, view: View): () => void {
  const proto = HTMLElement.prototype;
  const sizes: Record<string, (element: HTMLElement) => number> = {
    offsetTop: (element) =>
      element.classList.contains("mbk-layer")
        ? [...element.parentElement!.children].indexOf(element) * 24
        : 0,
    offsetHeight: (element) =>
      element.classList.contains("mbk-layer") ? 24 : 0,
    clientHeight: (element) =>
      element.classList.contains("mbk-layers-scroll") ? view.height : 0,
    clientWidth: (element) =>
      element.classList.contains("mbk-layers-scroll") ? view.width : 0,
  };
  const saved = Object.keys(sizes).map(
    (name) => [name, Object.getOwnPropertyDescriptor(proto, name)] as const,
  );
  for (const [name, size] of Object.entries(sizes))
    Object.defineProperty(proto, name, {
      configurable: true,
      get(this: HTMLElement) {
        return size(this);
      },
    });
  const observers: ResizeObserverCallback[] = [];
  const previous = Object.getOwnPropertyDescriptor(
    globalThis,
    "ResizeObserver",
  );
  Object.defineProperty(globalThis, "ResizeObserver", {
    configurable: true,
    writable: true,
    value: class Observer {
      constructor(callback: ResizeObserverCallback) {
        observers.push(callback);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  });
  t.after(() => {
    for (const [name, descriptor] of saved)
      if (descriptor) Object.defineProperty(proto, name, descriptor);
      else Reflect.deleteProperty(proto, name);
    if (previous) Object.defineProperty(globalThis, "ResizeObserver", previous);
    else Reflect.deleteProperty(globalThis, "ResizeObserver");
  });
  return () => {
    for (const callback of observers)
      callback([], {} as unknown as ResizeObserver);
  };
}

/** A top element row of a long page. */
function element(index: number, extra: Partial<LayersTreeRow> = {}) {
  return {
    id: `row-${index}`,
    depth: 0,
    disclosure: "none",
    layer: { kind: "element", name: `div.row-${index}` },
    ...extra,
  } satisfies LayersTreeRow;
}

/** Twelve top rows, with the row at `marked` marked. */
function page(marked?: number): LayersTreeRow[] {
  return Array.from({ length: 12 }, (_, index) =>
    element(index, { marked: index === marked }),
  );
}

function region(container: HTMLElement): HTMLElement {
  return container.querySelector(".mbk-layers-scroll")!;
}

// Row 10 stands at 240px; with its row of room in a 96px region, the region
// scrolls to 240 + 24 + 24 - 96.
const ROW_10_IN_VIEW = 192;

test("a tree whose first render holds the marked row scrolls the row into view", (t) => {
  layOut(t, { height: 96, width: 200 });
  const { container } = renderTree(page(10));
  assert.equal(region(container).scrollTop, ROW_10_IN_VIEW);
});

test("a mark made while the rows region has no box scrolls once the region gets its box", (t) => {
  const view = { height: 0, width: 0 };
  const resize = layOut(t, view);
  const { container, update } = renderTree(page());
  update(page(10));
  assert.equal(region(container).scrollTop, 0);
  // The closed sheet opens, and the region reports its old offsets first.
  Object.assign(view, { height: 96, width: 200 });
  fireEvent.scroll(region(container));
  resize();
  assert.equal(region(container).scrollTop, ROW_10_IN_VIEW);
});

test("rows that join above the marked row keep it in view", (t) => {
  layOut(t, { height: 96, width: 200 });
  const action = {
    id: "action",
    depth: 0,
    disclosure: "none",
    layer: { kind: "component", title: "Action", instanceId: "primary" },
    marked: true,
  } satisfies LayersTreeRow;
  const { container, update } = renderTree([{ ...action, marked: false }]);
  update([action]);
  assert.equal(region(container).scrollTop, 0);
  // The element rows join after the pending state, and the marked row,
  // with its same id, now stands at 240px.
  update([...page().slice(0, 10), action]);
  assert.equal(region(container).scrollTop, ROW_10_IN_VIEW);
});

test("a disclosure that the reader makes keeps the rows region still", (t) => {
  layOut(t, { height: 144, width: 200 });
  const calls: unknown[][] = [];
  const closed = page(3);
  closed[0] = { ...closed[0]!, disclosure: "closed" };
  const { container, update } = renderTree(page(), calls);
  update(closed);
  assert.equal(region(container).scrollTop, 0);
  fireEvent.click(container.querySelector("[data-layer-disclosure]")!);
  assert.deepEqual(calls, [["disclosure", "row-0", true]]);
  // The host opens the row: six rows join under it, above the marked row.
  const children = Array.from({ length: 6 }, (_, index) =>
    element(20 + index, { depth: 1 }),
  );
  update([
    { ...closed[0]!, disclosure: "open" },
    ...children,
    ...closed.slice(1),
  ]);
  assert.equal(region(container).scrollTop, 0);
});

test("a new mark that comes with a disclosure while the rows region hides scrolls once the region shows", (t) => {
  const view = { height: 96, width: 200 };
  const resize = layOut(t, view);
  const closed = page();
  closed[0] = { ...closed[0]!, disclosure: "closed" };
  const { container, update } = renderTree(closed);
  fireEvent.click(container.querySelector("[data-layer-disclosure]")!);
  // The sheet closes before the host opens the row, with a new mark.
  Object.assign(view, { height: 0, width: 0 });
  update([{ ...closed[0]!, disclosure: "open" }, ...page(10).slice(1)]);
  Object.assign(view, { height: 96, width: 200 });
  resize();
  assert.equal(region(container).scrollTop, ROW_10_IN_VIEW);
});

test("a marked row that the reader scrolled away from stays where the reader left it", (t) => {
  const view = { height: 96, width: 200 };
  const resize = layOut(t, view);
  const { container, update } = renderTree(page());
  update(page(10));
  const rows = region(container);
  assert.equal(rows.scrollTop, ROW_10_IN_VIEW);
  rows.scrollTop = 0;
  fireEvent.scroll(rows);
  update([...page(10), element(12)]);
  view.height = 72;
  resize();
  assert.equal(rows.scrollTop, 0);
  // The same selection with the same rows and size does not scroll either.
  assert.equal(screen.getAllByRole("treeitem").length, 13);
});

test("a marked row that the reader scrolls back to its exact place is kept in view again", (t) => {
  layOut(t, { height: 96, width: 200 });
  const { container, update } = renderTree(page());
  update(page(10));
  const rows = region(container);
  for (const top of [0, ROW_10_IN_VIEW]) {
    rows.scrollTop = top;
    fireEvent.scroll(rows);
  }
  // Four rows join above the marked row.
  const joined = [20, 21, 22, 23].map((index) => element(index));
  update([...joined, ...page(10)]);
  assert.equal(rows.scrollTop, ROW_10_IN_VIEW + joined.length * 24);
});

test("a scroll event that reads the next height of a shrinking region still lets that size change keep the row's room", (t) => {
  const view = { height: 240, width: 200 };
  const resize = layOut(t, view);
  const { container, update } = renderTree(page());
  update(page(8));
  const rows = region(container);
  assert.equal(rows.scrollTop, 0);
  // A step of the sheet's height transition: the event of the rule's own
  // last scroll fires before the size change, and its handler reads the new
  // height. Row 8 ends at 216, with a row of room below it.
  view.height = 220;
  fireEvent.scroll(rows);
  resize();
  assert.equal(rows.scrollTop, 216 + 24 - 220);
  // A larger step hides the row when the event reads the height, and the
  // event is still not the reader's.
  view.height = 150;
  fireEvent.scroll(rows);
  resize();
  assert.equal(rows.scrollTop, 216 + 24 - 150);
});
