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
  /** The current row's name. Another name gives the row another element. */
  row: string;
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
    <div hidden={!shown} ref={scrollRef}>
      <summary data-row="folder" ref={summaryRef(FOLDER)} />
      <a data-row={row} href="/" key={row} ref={currentRowRef} />
    </div>
  );
}

/**
 * Give each element that shows a height, and observe sizes, which happy-dom
 * does not do. The returned function reports each observed element.
 */
function observeSizes(t: TestContext): () => void {
  t.mock.getter(
    HTMLElement.prototype,
    "clientHeight",
    function (this: HTMLElement) {
      return this.closest("[hidden]") ? 0 : 50;
    },
  );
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

test("a new route's row waits while the catalogue hides, and a folder reveal takes its place", (t) => {
  registerDom(t);
  const reportSizes = observeSizes(t);
  const scrolled: (string | undefined)[] = [];
  t.mock.method(
    HTMLElement.prototype,
    "scrollIntoView",
    function (this: HTMLElement) {
      scrolled.push(this.dataset["row"]);
    },
  );
  let state = initialState(baseModel(), "/");
  let row = "home";
  const view = render(<Catalogue row={row} shown state={state} />);
  const step = (
    name: string,
    shown: boolean,
    change: Partial<ShellState>,
    expected: readonly string[],
  ) => {
    scrolled.length = 0;
    state = { ...state, ...change };
    view.rerender(<Catalogue row={row} shown={shown} state={state} />);
    reportSizes();
    assert.deepEqual(scrolled, expected, name);
  };
  const route = (next: string) => {
    row = next;
    return { routeInstallation: state.routeInstallation + 1 };
  };
  const reveal = () => ({
    revealedFolder: { key: FOLDER, selection: state.selection },
  });

  step("a route while the catalogue shows", true, route("first"), ["first"]);
  step("a route while the catalogue hides", false, route("second"), []);
  step("a later route while the catalogue hides", false, route("third"), []);
  row = "third, published again";
  step("a publication replaces the row's element", false, {}, []);
  step("the catalogue shows", true, {}, [row]);
  step("the catalogue hides", false, {}, []);
  step("the catalogue shows again", true, {}, []);
  step("another route while the catalogue hides", false, route("fourth"), []);
  step("a folder reveal shows the catalogue", true, reveal(), ["folder"]);
  step("the catalogue hides after the reveal", false, {}, []);
  step("the catalogue shows after the reveal", true, {}, []);
  view.unmount();
});
