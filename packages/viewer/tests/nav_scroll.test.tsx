/**
 * The catalogue's scroll to the row of a new route: a route that changes
 * while the catalogue hides scrolls once, when the catalogue next shows, and
 * a folder reveal takes the place of a scroll that waits.
 */

import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { render } from "@testing-library/react";

import type { NavigationSection } from "@mokly/ui/catalogue-tree";

import { useNavigationScroll } from "../src/shell/nav_scroll.js";
import type { ShellState } from "../src/shell/store_state.js";

import { registerDom } from "./canvas_frame_fixture.js";
import { baseModel, initialState } from "./disclosure_evidence_fixture.js";

const FOLDER = "folder:specs:product";

/** The folder row's place, and the offset where the reader left the catalogue. */
const FOLDER_TOP = 50;
const READER = 1000;

const SECTIONS: readonly NavigationSection[] = [
  {
    id: "specs",
    label: "Specs",
    disclosure: "specs",
    open: true,
    hidden: false,
    rows: [
      {
        kind: "folder",
        key: "folder:product",
        label: "Product",
        disclosure: FOLDER,
        open: true,
        depth: 0,
        hidden: false,
        count: 0,
        rows: [],
      },
    ],
  },
];

interface CatalogueProps {
  /** The current row's place. Another place gives the row another element. */
  row: number;
  shown: boolean;
  state: ShellState;
}

/** The catalogue's scroller, with a folder's row and the current row. */
function Catalogue({ row, shown, state }: CatalogueProps) {
  const { currentRowRef, scrollRef, summaryRef } = useNavigationScroll(
    { interactive: true, state },
    SECTIONS,
  );
  return (
    <div data-catalogue="" hidden={!shown} ref={scrollRef}>
      <summary data-top={FOLDER_TOP} ref={summaryRef(FOLDER)} />
      <a data-top={row} href="/" key={row} ref={currentRowRef} />
    </div>
  );
}

/** Observe sizes. The returned function reports each observed element. */
function observeSizes(t: TestContext): () => void {
  const observing = new Set<() => void>();
  const saved = globalThis.ResizeObserver;
  t.after(() => {
    globalThis.ResizeObserver = saved;
  });
  globalThis.ResizeObserver = class implements ResizeObserver {
    private readonly run: () => void;
    constructor(callback: ResizeObserverCallback) {
      this.run = () => callback([], this);
    }
    observe() {
      observing.add(this.run);
    }
    unobserve() {}
    disconnect() {
      observing.delete(this.run);
    }
  };
  return () => {
    for (const run of [...observing]) run();
  };
}

/**
 * Lay the catalogue out, which happy-dom does not do: a view 50px high, and
 * rows 20px high at their places. An element that hides, or that left the
 * page, has no box.
 */
function layOut(t: TestContext): void {
  const boxless = (element: Element) =>
    !element.isConnected || element.closest("[hidden]") !== null;
  t.mock.getter(
    HTMLElement.prototype,
    "clientHeight",
    function (this: HTMLElement) {
      return boxless(this) ? 0 : 50;
    },
  );
  t.mock.method(
    HTMLElement.prototype,
    "getBoundingClientRect",
    function (this: HTMLElement) {
      if (boxless(this)) return new DOMRect();
      const place = this.dataset["top"];
      if (place === undefined) return new DOMRect(0, 0, 100, 50);
      const top = Number(place) - this.parentElement!.scrollTop;
      return new DOMRect(0, top, 100, 20);
    },
  );
}

test("a new route's row waits while the catalogue hides, and a folder reveal takes its place", (t) => {
  registerDom(t);
  layOut(t);
  const reportSizes = observeSizes(t);
  let state = initialState(baseModel(), "/");
  let row = 100;
  const view = render(<Catalogue row={row} shown state={state} />);
  const writes: number[] = [];
  let offset = 0;
  Object.defineProperty(
    view.container.querySelector("[data-catalogue]"),
    "scrollTop",
    {
      get: () => offset,
      set: (top: number) => {
        offset = top;
        writes.push(top);
      },
    },
  );
  // Each step starts with the catalogue at the reader's place below every
  // row, so a scroll to a row brings its top to the top of the view.
  const step = (
    name: string,
    shown: boolean,
    change: Partial<ShellState>,
    expected: readonly number[],
  ) => {
    offset = READER;
    writes.length = 0;
    state = { ...state, ...change };
    view.rerender(<Catalogue row={row} shown={shown} state={state} />);
    reportSizes();
    assert.deepEqual(writes, expected, name);
  };
  const route = (next: number) => {
    row = next;
    return { routeInstallation: state.routeInstallation + 1 };
  };
  const reveal = () => ({
    revealedFolder: { key: FOLDER, selection: state.selection },
  });

  step("a route while the catalogue shows", true, route(200), [200]);
  step("a route while the catalogue hides", false, route(300), []);
  step("a later route while the catalogue hides", false, route(400), []);
  row = 500;
  step("a publication replaces the row's element", false, {}, []);
  step("the catalogue shows", true, {}, [500]);
  step("the catalogue hides", false, {}, []);
  step("the catalogue shows again", true, {}, []);
  step("another route while the catalogue hides", false, route(600), []);
  step("a folder reveal shows the catalogue", true, reveal(), [FOLDER_TOP]);
  step("the catalogue hides after the reveal", false, {}, []);
  step("the catalogue shows after the reveal", true, {}, []);
  view.unmount();
});
