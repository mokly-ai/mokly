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
import type { ShellStore } from "../src/shell/store_context.js";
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

/** The catalogue's scroller, with a folder's row and the current row. */
function Catalogue({ shown, state }: { shown: boolean; state: ShellState }) {
  const store = { interactive: true, state } as ShellStore;
  const { currentRowRef, scrollRef, summaryRef } = useNavigationScroll(
    store,
    SECTIONS,
  );
  return (
    <div hidden={!shown} ref={scrollRef}>
      <summary data-row="folder" ref={summaryRef(FOLDER)} />
      <a data-row="current" href="/" ref={currentRowRef} />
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
  const view = render(<Catalogue shown state={state} />);
  const step = (
    name: string,
    shown: boolean,
    change: Partial<ShellState>,
    expected: readonly string[],
  ) => {
    scrolled.length = 0;
    state = { ...state, ...change };
    view.rerender(<Catalogue shown={shown} state={state} />);
    reportSizes();
    assert.deepEqual(scrolled, expected, name);
  };
  const route = () => ({ routeInstallation: state.routeInstallation + 1 });
  const reveal = () => ({
    revealedFolder: { key: FOLDER, selection: state.selection },
  });

  step("a route while the catalogue shows", true, route(), ["current"]);
  step("a route while the catalogue hides", false, route(), []);
  step("the catalogue shows", true, {}, ["current"]);
  step("the catalogue hides", false, {}, []);
  step("the catalogue shows again", true, {}, []);
  step("another route while the catalogue hides", false, route(), []);
  step("a folder reveal shows the catalogue", true, reveal(), ["folder"]);
  step("the catalogue hides after the reveal", false, {}, []);
  step("the catalogue shows after the reveal", true, {}, []);
  view.unmount();
});
