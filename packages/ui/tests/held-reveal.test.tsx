import "./dom.js";

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, render } from "@testing-library/react";
import { StrictMode, useLayoutEffect, useRef } from "react";

import {
  useHeldReveal,
  type HeldReveal,
} from "../src/held-reveal/held-reveal.js";

/** A scroller that a test hides and shows, and the observers that run on it. */
interface Layout {
  /** The scroller's height, 0 while it hides. */
  height: number;
  /** The callbacks of the observers that observe an element now. */
  observing: Set<() => void>;
}

/** Give the scroller a height and resize observers, which happy-dom lacks. */
function layOut(t: TestContext, height: number): Layout {
  const layout: Layout = { height, observing: new Set() };
  t.mock.getter(HTMLElement.prototype, "clientHeight", () => layout.height);
  class Observer {
    private readonly run: () => void;
    constructor(callback: ResizeObserverCallback) {
      this.run = () => callback([], this as unknown as ResizeObserver);
    }
    observe() {
      layout.observing.add(this.run);
    }
    unobserve() {}
    disconnect() {
      layout.observing.delete(this.run);
    }
  }
  const saved = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");
  Object.defineProperty(globalThis, "ResizeObserver", {
    configurable: true,
    value: Observer,
    writable: true,
  });
  t.after(() => {
    if (saved) Object.defineProperty(globalThis, "ResizeObserver", saved);
    else Reflect.deleteProperty(globalThis, "ResizeObserver");
  });
  return layout;
}

/** Change the scroller's height, and report it as the browser does. */
function resize(layout: Layout, height: number): void {
  layout.height = height;
  act(() => {
    for (const run of [...layout.observing]) run();
  });
}

/**
 * Render a scroller, which can make its first request as it mounts, and give
 * the reveal that it holds. Strict mode runs each effect again after its
 * cleanup, as a host can.
 */
function renderScroller(first?: () => void) {
  let held: HeldReveal | undefined;
  let requested = first === undefined;
  function Scroller() {
    const scroller = useRef<HTMLDivElement>(null);
    const own = useHeldReveal(scroller);
    held = own;
    useLayoutEffect(() => {
      if (requested) return;
      requested = true;
      own.request(first!);
    }, [own]);
    return <div ref={scroller} />;
  }
  const tree = () => (
    <StrictMode>
      <Scroller />
    </StrictMode>
  );
  const { rerender, unmount } = render(tree());
  return { held: held!, update: () => rerender(tree()), unmount };
}

test("requests made while the scroller has no box serve the last one, once, when it gets a box", (t) => {
  const layout = layOut(t, 0);
  const { held } = renderScroller();
  const served: string[] = [];
  held.request(() => served.push("first"));
  held.request(() => served.push("second"));
  resize(layout, 0);
  assert.equal(served.length, 0);
  resize(layout, 200);
  assert.deepEqual(served, ["second"]);
  assert.equal(layout.observing.size, 0);
  // The scroller hides and shows again without a new request.
  resize(layout, 0);
  resize(layout, 200);
  assert.deepEqual(served, ["second"]);
  // A shown scroller serves a request at once.
  held.request(() => served.push("third"));
  assert.deepEqual(served, ["second", "third"]);
});

test("a cancelled request is not served, and an unmount stops the observer of one that waits", (t) => {
  const layout = layOut(t, 0);
  const { held, unmount, update } = renderScroller();
  const served: string[] = [];
  held.request(() => served.push("cancelled"));
  held.cancel();
  assert.equal(layout.observing.size, 0);
  // The scroller shows and renders again.
  resize(layout, 200);
  update();
  assert.equal(served.length, 0);
  resize(layout, 0);
  held.request(() => served.push("never shown"));
  assert.equal(layout.observing.size, 1);
  unmount();
  assert.equal(layout.observing.size, 0);
  assert.equal(served.length, 0);
});

test("a request made as a hidden scroller mounts waits through effects that strict mode runs again", (t) => {
  const layout = layOut(t, 0);
  const served: string[] = [];
  renderScroller(() => served.push("first"));
  assert.equal(layout.observing.size, 1);
  resize(layout, 200);
  assert.deepEqual(served, ["first"]);
});
