/**
 * The open rows of Inspect's Layers tree in a viewer with two frames: each
 * frame has a row, only the current frame stands open at first, a selection
 * opens its frame and its path, and a selection that clears keeps each row
 * as the reader left it, on every frame. The page is `listedPage`, a Toolbar whose slot holds a paragraph and an
 * Action, on the desktop frame and on the mobile frame of the home screen.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";

import type { FrameEvent } from "@mokly/frame";

import { flush } from "./data_fakes.js";
import { elementHost } from "./frame_element_host_fixture.js";
import { listedPage } from "./layers_fixture.js";

test("a selection that clears keeps each row as the reader left it, and each frame keeps its own rows", async (t) => {
  const page = listedPage();
  const [, action] = page.usage.instances.map(({ key }) => key);
  const host = await elementHost(t, { page, tab: "Inspect", viewport: "both" });
  const tree = () =>
    within(host.rendered.container).getByRole("region", { name: "Layers" });
  const rows = () =>
    within(tree())
      .queryAllByRole("treeitem")
      .map((item) => item.textContent);
  const head = () => tree().querySelector("h3")?.textContent;
  const step = async (event: FrameEvent, viewport?: string) => {
    host.emit(event, viewport);
    await act(flush);
  };
  const escape = () => step({ type: "canvas-key", key: "escape" });
  const toggle = async (name: string) => {
    const row = within(tree()).getByRole("treeitem", { name });
    const disclosure = row.querySelector("[data-layer-disclosure]");
    assert.ok(disclosure, name);
    await act(async () => {
      fireEvent.click(disclosure);
      await flush();
    });
  };
  const toolbar = "components/toolbar · top";
  const desktop = "Desktop · Light";
  const mobile = "Mobile · Light";
  // The catalogue has no Toolbar entry, so its row names its path.
  assert.equal(head(), "Layers 2 frames");
  assert.deepEqual(rows(), [desktop, "main", toolbar, mobile]);

  // On the desktop frame: the Action's `button`, session id 4, then the
  // reader closes its own row, and Escape steps up to the Toolbar and then
  // clears.
  const click = { type: "click", key: action!, boxes: [], element: 4 } as const;
  await step(click);
  const path = [
    "main",
    toolbar,
    "div.toolbar",
    "children · from Home",
    "p",
    "Action · save",
  ];
  assert.deepEqual(rows(), [desktop, ...path, "button.action", mobile]);
  await toggle("Action · save");
  await escape();
  await escape();
  assert.deepEqual(rows(), [desktop, ...path, mobile]);

  // A selection on the mobile frame opens that frame and the path there.
  // The desktop frame was open only as the current frame, so it closes.
  await step(click, "mobile");
  assert.deepEqual(rows(), [desktop, mobile, ...path, "button.action"]);
  // After the clear, the desktop frame is the current one again, and it
  // keeps the rows that the reader left there.
  await escape();
  await escape();
  assert.deepEqual(rows(), [desktop, ...path, mobile]);
  // The mobile frame keeps its rows also while its own row is closed.
  await toggle(mobile);
  assert.deepEqual(rows(), [
    desktop,
    ...path,
    mobile,
    ...path,
    "button.action",
  ]);
});
