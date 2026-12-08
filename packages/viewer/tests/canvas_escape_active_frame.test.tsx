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
  const [toolbar, action] = page.usage.instances.map(({ key }) => key);
  const host = await elementHost(t, { mounted, page, tab: "Inspect" });
  /** The instance that Inspect's Components list marks selected. */
  const pressed = () =>
    host.rendered.container
      .querySelector('.mbk-instance-select[aria-pressed="true"]')
      ?.getAttribute("data-instance-key") ?? undefined;
  const step = async (event: Parameters<typeof host.emit>[0]) => {
    host.emit(event);
    await act(flush);
  };
  const escape = () => step({ type: "canvas-key", key: "escape" });

  await step({ type: "click", key: action!, boxes: [], element: 3 });
  assert.equal(pressed(), action);
  assert.deepEqual(scrolls, [false]);
  await step({ type: "click", key: action!, boxes: [], element: 3 });
  assert.equal(pressed(), undefined);
  // The button is a top element of the Action, which holds it.
  await escape();
  assert.equal(pressed(), action);
  assert.deepEqual(scrolls, [false]);
  // The Toolbar holds the Action through its slot.
  await escape();
  assert.equal(pressed(), toolbar);
  assert.deepEqual(scrolls, [false]);
  await escape();
  assert.equal(pressed(), undefined);
  assert.deepEqual(scrolls, [false, true]);
});
