import "./dom.js";

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, render } from "@testing-library/react";
import {
  StrictMode,
  useLayoutEffect,
  useRef,
  type ComponentProps,
} from "react";

import {
  useHeldReveal,
  type HeldReveal,
} from "../src/held-reveal/held-reveal.js";

/** A scroller that a test hides and shows, and the observers that run on it. */
interface Layout {
  /** The scroller's height, 0 while it hides. */
  height: number;
  /** Each element that is observed now, with its observer's callback. */
  observing: Map<Element, () => void>;
}

/** Give the scroller a height and resize observers, which happy-dom lacks. */
function layOut(t: TestContext, height: number): Layout {
  const layout: Layout = { height, observing: new Map() };
  t.mock.getter(HTMLElement.prototype, "clientHeight", () => layout.height);
  class Observer {
    private readonly run: () => void;
    constructor(callback: ResizeObserverCallback) {
      this.run = () => callback([], this as unknown as ResizeObserver);
    }
    observe(element: Element) {
      layout.observing.set(element, this.run);
    }
    unobserve() {}
    disconnect() {
      for (const [element, run] of layout.observing)
        if (run === this.run) layout.observing.delete(element);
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
    for (const run of [...layout.observing.values()]) run();
  });
}

/**
 * A scroller that makes each new `reveal` of its owner as a request, once.
 * Another `element` replaces the scroller's element.
 */
function Scroller({
  element = "first",
  onHeld,
  reveal,
}: {
  element?: string;
  onHeld?: (held: HeldReveal) => void;
  reveal?: () => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const held = useHeldReveal(scroller);
  onHeld?.(held);
  const made = useRef<() => void>(undefined);
  useLayoutEffect(() => {
    if (!reveal || made.current === reveal) return;
    made.current = reveal;
    held.request(reveal);
  }, [held, reveal]);
  return <div key={element} ref={scroller} />;
}

/**
 * Render a scroller in strict mode, which runs each effect again after its
 * cleanup, as a host can, and give the reveal that it holds.
 */
function renderScroller(first: ComponentProps<typeof Scroller> = {}) {
  let held: HeldReveal | undefined;
  const tree = (props: ComponentProps<typeof Scroller>) => (
    <StrictMode>
      <Scroller {...props} onHeld={(own) => (held = own)} />
    </StrictMode>
  );
  const { rerender, unmount } = render(tree(first));
  return {
    held: held!,
    unmount,
    update: (props: ComponentProps<typeof Scroller> = {}) =>
      rerender(tree(props)),
  };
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

test("a request made in the render that shows the scroller replaces the one that waits", (t) => {
  const layout = layOut(t, 0);
  const served: string[] = [];
  const { update } = renderScroller({ reveal: () => served.push("waits") });
  layout.height = 200;
  update({ reveal: () => served.push("opens") });
  resize(layout, 200);
  assert.deepEqual(served, ["opens"]);
});

test("a cancelled request is not served, and an unmount stops the observer of one that waits", (t) => {
  const layout = layOut(t, 0);
  const { held, unmount, update } = renderScroller();
  const served: string[] = [];
  held.request(() => served.push("cancelled"));
  held.cancel();
  assert.equal(layout.observing.size, 0);
  // The scroller renders again and shows.
  update();
  resize(layout, 200);
  assert.equal(served.length, 0);
  resize(layout, 0);
  held.request(() => served.push("never shown"));
  assert.equal(layout.observing.size, 1);
  unmount();
  assert.equal(layout.observing.size, 0);
  assert.equal(served.length, 0);
});

test("a request made as a hidden scroller mounts waits through strict mode's second effects, and through a new element of the scroller", (t) => {
  const layout = layOut(t, 0);
  const served: string[] = [];
  const reveal = () => served.push("first");
  const { update } = renderScroller({ reveal });
  assert.equal(layout.observing.size, 1);
  const [mounted] = layout.observing.keys();
  update({ element: "second", reveal });
  assert.equal(layout.observing.size, 1);
  assert.equal(layout.observing.has(mounted!), false);
  resize(layout, 200);
  assert.deepEqual(served, ["first"]);
});
