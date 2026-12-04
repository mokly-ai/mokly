import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";

import { scrollToStartWhenShown } from "../src/shell/scroll_within.js";

import { unregisterDom } from "./dom_teardown.js";

/**
 * A scroller that holds a section 120px below its top. The section has a
 * box while `shown` holds, and the window's resize observer is a fake whose
 * callback the test calls, as the browser does when the section's box
 * changes.
 */
function scene(t: TestContext) {
  GlobalRegistrator.register();
  t.after(unregisterDom);
  const scroller = document.createElement("div");
  scroller.style.overflowY = "auto";
  const section = document.createElement("section");
  scroller.append(section);
  document.body.append(scroller);
  const state = { shown: false, observed: 0, disconnected: 0 };
  const callbacks = new Set<() => void>();
  Object.defineProperty(section, "getClientRects", {
    value: () => (state.shown ? [section.getBoundingClientRect()] : []),
  });
  Object.defineProperty(section, "getBoundingClientRect", {
    value: () => new DOMRect(0, 120, 100, 40),
  });
  Object.defineProperty(window, "ResizeObserver", {
    configurable: true,
    value: class {
      readonly #callback: () => void;
      constructor(callback: () => void) {
        this.#callback = callback;
      }
      observe() {
        state.observed += 1;
        callbacks.add(this.#callback);
      }
      disconnect() {
        state.disconnected += 1;
        callbacks.delete(this.#callback);
      }
    },
  });
  return {
    /** Call each observer that still observes. */
    resize: () => [...callbacks].forEach((callback) => callback()),
    scroller,
    section,
    state,
  };
}

test("a shown section scrolls to the start of its scroller at once", (t) => {
  const { scroller, section, state } = scene(t);
  state.shown = true;
  scrollToStartWhenShown(section);
  assert.equal(scroller.scrollTop, 120);
  assert.equal(state.observed, 0);
});

test("a hidden section scrolls once it shows, and only then", (t) => {
  const { resize, scroller, section, state } = scene(t);
  scrollToStartWhenShown(section);
  assert.equal(scroller.scrollTop, 0);
  assert.equal(state.observed, 1);
  // The observer reports while the section is still hidden.
  resize();
  assert.equal(scroller.scrollTop, 0);
  // Inspect shows again: the section gets its box.
  state.shown = true;
  resize();
  assert.equal(scroller.scrollTop, 120);
  assert.equal(state.disconnected, 1);
});

test("a dropped request does not scroll when the section shows later", (t) => {
  const { resize, scroller, section, state } = scene(t);
  const drop = scrollToStartWhenShown(section);
  drop();
  assert.equal(state.disconnected, 1);
  state.shown = true;
  resize();
  assert.equal(scroller.scrollTop, 0);
});
