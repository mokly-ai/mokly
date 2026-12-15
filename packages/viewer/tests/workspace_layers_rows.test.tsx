/**
 * The open rows of Inspect's Layers tree in a viewer with two frames: a
 * selection that clears on the tree's frame keeps each row as the reader
 * left it, and a tree whose frame changes opens at its default depth. The
 * page is `listedPage`, a Toolbar whose slot holds a paragraph and an
 * Action, on the desktop frame and on the mobile frame of the home screen.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";

import type { FrameEvent } from "@mokly/frame";

import { flush } from "./data_fakes.js";
import { elementHost } from "./frame_element_host_fixture.js";
import { listedPage } from "./layers_fixture.js";

test("a selection that clears keeps each row as the reader left it, and a new frame opens at the default depth", async (t) => {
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
  const defaultDepth = ["main", toolbar];
  // The catalogue has no Toolbar entry, so its row names its path.
  assert.equal(head(), "Layers Desktop · Light");
  assert.deepEqual(rows(), defaultDepth);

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
  assert.deepEqual(rows(), [...path, "button.action"]);
  await toggle("Action · save");
  await escape();
  await escape();
  assert.equal(head(), "Layers Desktop · Light");
  assert.deepEqual(rows(), path);

  // On the mobile frame, the tree lists that frame from its default depth
  // and the selection's path. Back on the desktop frame after the clear, it
  // opens at the default depth, not at the rows that the desktop kept.
  await step(click, "mobile");
  assert.equal(head(), "Layers Mobile · Light");
  assert.deepEqual(rows(), [
    "main",
    toolbar,
    "div.toolbar",
    "children · from Home",
    "p",
    "Action · save",
    "button.action",
  ]);
  await escape();
  await escape();
  assert.equal(head(), "Layers Desktop · Light");
  assert.deepEqual(rows(), defaultDepth);
});
