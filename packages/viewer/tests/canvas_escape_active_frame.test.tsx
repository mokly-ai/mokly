/**
 * Escape and the canvas's active frame in a viewer's Inspect, under the
 * active frame contract's "Which Frame Is Active": an Escape that steps the
 * selection up keeps its frame active, from an element to its holding
 * component and from a nested component to the component that holds it, and
 * an Escape that clears the selection ends the active frame. The frame's
 * wheel choices show the active frame: false while it is active.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import { flush } from "./data_fakes.js";
import { elementHost } from "./frame_element_host_fixture.js";
import { elementMount } from "./frame_elements_fixture.js";
import { checkedPage } from "./layers_fixture.js";

test("an Escape that steps the selection up keeps its frame active, and the Escape that clears the selection ends it", async (t) => {
  const scrolls: boolean[] = [];
  const mounted = elementMount();
  mounted.canvasScroll = async (forward) => {
    scrolls.push(forward);
  };
  // A Toolbar whose slot holds an Action, whose button is element 3.
  const page = checkedPage();
  const [, action] = page.usage.instances.map(({ key }) => key);
  const host = await elementHost(t, { mounted, page, tab: "Inspect" });
  /** The row of the selection, which Inspect's Layers tree marks. */
  const marked = () =>
    host.rendered.queryByRole("treeitem", { selected: true })?.textContent ??
    undefined;
  const step = async (event: Parameters<typeof host.emit>[0]) => {
    host.emit(event);
    await act(flush);
  };
  const escape = () => step({ type: "canvas-key", key: "escape" });

  await step({ type: "click", key: action!, boxes: [], element: 3 });
  assert.equal(marked(), "Action · save");
  assert.deepEqual(scrolls, [false]);
  await step({ type: "click", key: action!, boxes: [], element: 3 });
  assert.equal(marked(), "button.action");
  // The button is a top element of the Action, which holds it.
  await escape();
  assert.equal(marked(), "Action · save");
  assert.deepEqual(scrolls, [false]);
  // The Toolbar holds the Action through its slot.
  await escape();
  // The catalogue has no Toolbar entry, so the row names its path.
  assert.equal(marked(), "components/toolbar · top");
  assert.deepEqual(scrolls, [false]);
  await escape();
  assert.equal(marked(), undefined);
  assert.deepEqual(scrolls, [false, true]);
});
